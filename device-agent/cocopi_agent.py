#!/usr/bin/env python3
"""CocoPi outbound device agent.

The agent connects to the portal relay over WebSocket, registers a stable
device ID, sends heartbeats, and executes authenticated commands from the
cloud. It intentionally uses only the Python standard library so it can be
copied to an existing device without rebuilding firmware.
"""

import argparse
import base64
import hashlib
import json
import logging
import os
import random
import select
import signal
import socket
import ssl
import struct
import subprocess
import sys
import threading
import time
import uuid
from urllib.parse import urlparse


VERSION = "0.1.0"
DEFAULT_CONFIG_PATH = "/etc/cocopi-agent.json"
WEBSOCKET_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_COMMAND_LENGTH = 400 * 1024
MAX_OUTPUT_BYTES = 2 * 1024 * 1024


def stop_process_tree(process, force=False):
    try:
        if os.name == "nt":
            command = ["taskkill", "/PID", str(process.pid), "/T"]
            if force:
                command.append("/F")
            subprocess.run(
                command,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
            )
        else:
            os.killpg(
                process.pid,
                signal.SIGKILL if force else signal.SIGTERM,
            )
    except (AttributeError, ProcessLookupError, OSError):
        try:
            process.kill()
        except OSError:
            pass


def derive_device_id():
    for path in ("/etc/machine-id", "/var/lib/dbus/machine-id"):
        try:
            with open(path, "r", encoding="utf-8") as handle:
                value = handle.read().strip()
            if value:
                digest = hashlib.sha256(value.encode("utf-8")).hexdigest()
                return "cocopi-%s" % digest[:16]
        except OSError:
            pass
    raw = "%s-%s" % (socket.gethostname(), uuid.getnode())
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    return "cocopi-%s" % digest[:16]


def configure_logging():
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


class WebSocketError(Exception):
    pass


class WebSocketClient:
    def __init__(self, url, token, ca_file=None):
        parsed = urlparse(url)
        if parsed.scheme not in ("ws", "wss") or not parsed.hostname:
            raise ValueError("relay_url must be a ws:// or wss:// URL")
        self.url = url
        self.token = token
        self.ca_file = ca_file
        self.sock = None
        self.send_lock = threading.Lock()

    def connect(self, timeout=15):
        parsed = urlparse(self.url)
        secure = parsed.scheme == "wss"
        port = parsed.port or (443 if secure else 80)
        path = parsed.path or "/"
        if parsed.query:
            path += "?" + parsed.query

        raw_socket = socket.create_connection(
            (parsed.hostname, port), timeout=timeout
        )
        if secure:
            context = ssl.create_default_context(cafile=self.ca_file)
            raw_socket = context.wrap_socket(
                raw_socket, server_hostname=parsed.hostname
            )
        raw_socket.settimeout(timeout)
        self.sock = raw_socket

        key = base64.b64encode(os.urandom(16)).decode("ascii")
        host_header = parsed.hostname
        if parsed.port:
            host_header += ":%d" % parsed.port
        request = (
            "GET %s HTTP/1.1\r\n"
            "Host: %s\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            "Sec-WebSocket-Key: %s\r\n"
            "Sec-WebSocket-Version: 13\r\n"
            "User-Agent: CocoPi-Agent/%s\r\n"
            "%s"
            "\r\n"
        ) % (
            path,
            host_header,
            key,
            VERSION,
            (
                "Authorization: Bearer %s\r\n" % self.token
                if self.token
                else ""
            ),
        )
        raw_socket.sendall(request.encode("utf-8"))

        response = bytearray()
        while b"\r\n\r\n" not in response:
            if len(response) > 64 * 1024:
                raise WebSocketError("WebSocket handshake response is too large")
            chunk = raw_socket.recv(1)
            if not chunk:
                raise WebSocketError("WebSocket handshake closed unexpectedly")
            response.extend(chunk)

        header_text = response.decode("latin1")
        status_line = header_text.split("\r\n", 1)[0]
        if " 101 " not in status_line:
            raise WebSocketError("WebSocket handshake failed: %s" % status_line)

        expected_accept = base64.b64encode(
            hashlib.sha1((key + WEBSOCKET_GUID).encode("ascii")).digest()
        ).decode("ascii")
        headers = {}
        for line in header_text.split("\r\n")[1:]:
            if ":" in line:
                name, value = line.split(":", 1)
                headers[name.strip().lower()] = value.strip()
        if headers.get("sec-websocket-accept") != expected_accept:
            raise WebSocketError("WebSocket handshake validation failed")

        raw_socket.settimeout(1)
        logging.info("connected to relay %s", self.url)

    def _send_frame(self, opcode, payload):
        if not self.sock:
            raise WebSocketError("WebSocket is not connected")
        payload = bytes(payload or b"")
        length = len(payload)
        header = bytearray([0x80 | opcode])
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", length))
        mask = os.urandom(4)
        masked = bytearray(payload)
        for index in range(length):
            masked[index] ^= mask[index % 4]
        with self.send_lock:
            self.sock.sendall(bytes(header) + mask + bytes(masked))

    def send_json(self, payload):
        self._send_frame(1, json.dumps(payload, ensure_ascii=False).encode("utf-8"))

    def _recv_exact(self, size):
        chunks = bytearray()
        while len(chunks) < size:
            chunk = self.sock.recv(size - len(chunks))
            if not chunk:
                raise WebSocketError("relay connection closed")
            chunks.extend(chunk)
        return bytes(chunks)

    def _read_frame(self, timeout):
        readable, _, _ = select.select([self.sock], [], [], timeout)
        if not readable:
            return None

        old_timeout = self.sock.gettimeout()
        self.sock.settimeout(10)
        try:
            first, second = self._recv_exact(2)
            final = bool(first & 0x80)
            opcode = first & 0x0F
            masked = bool(second & 0x80)
            length = second & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._recv_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._recv_exact(8))[0]
            if length > 2 * 1024 * 1024:
                raise WebSocketError("WebSocket frame is too large")
            mask = self._recv_exact(4) if masked else None
            payload = bytearray(self._recv_exact(length))
            if mask:
                for index in range(length):
                    payload[index] ^= mask[index % 4]
            return final, opcode, bytes(payload)
        finally:
            self.sock.settimeout(old_timeout)

    def recv_json(self, timeout=1):
        message = bytearray()
        message_opcode = None
        while True:
            frame = self._read_frame(timeout)
            if frame is None:
                return None
            final, opcode, payload = frame
            if opcode == 8:
                raise WebSocketError("relay closed the WebSocket")
            if opcode == 9:
                self._send_frame(10, payload)
                continue
            if opcode == 10:
                continue
            if opcode in (1, 2):
                message_opcode = opcode
                message.extend(payload)
            elif opcode == 0:
                message.extend(payload)
            else:
                continue
            if final:
                if message_opcode != 1:
                    raise WebSocketError("only text WebSocket messages are supported")
                return json.loads(message.decode("utf-8"))

    def close(self):
        if not self.sock:
            return
        try:
            self._send_frame(8, b"")
        except Exception:
            pass
        try:
            self.sock.close()
        finally:
            self.sock = None


class CocoPiAgent:
    def __init__(self, config):
        self.config = config
        self.client = None
        self.stop_event = threading.Event()
        self.connection_open = False
        self.command_slots = threading.Semaphore(
            int(config.get("max_concurrent_commands", 4))
        )
        self.started_at = time.time()

    def _send_log(self, message):
        if not self.connection_open or not self.client:
            return
        try:
            self.client.send_json({
                "type": "log",
                "message": str(message)[:2000],
            })
        except Exception:
            pass

    def _execute(self, request_id, command, timeout_ms):
        acquired = self.command_slots.acquire(timeout=0.2)
        if not acquired:
            try:
                self.client.send_json({
                    "type": "result",
                    "requestId": request_id,
                    "code": -1,
                    "error": "device is busy",
                })
            except Exception:
                pass
            return

        process = None
        output_size = {"value": 0}
        output_lock = threading.Lock()

        def pump(stream, stream_name):
            try:
                while True:
                    data = stream.readline()
                    if not data:
                        break
                    with output_lock:
                        remaining = MAX_OUTPUT_BYTES - output_size["value"]
                        if remaining <= 0:
                            continue
                        encoded = data.encode("utf-8", errors="replace")
                        if len(encoded) > remaining:
                            data = encoded[:remaining].decode(
                                "utf-8", errors="replace"
                            )
                            encoded = data.encode("utf-8")
                        output_size["value"] += len(encoded)
                    self.client.send_json({
                        "type": "chunk",
                        "requestId": request_id,
                        "stream": stream_name,
                        "data": data,
                    })
            except Exception:
                pass

        try:
            if os.name == "nt":
                command_args = ["cmd.exe", "/d", "/s", "/c", command]
                process_options = {
                    "creationflags": subprocess.CREATE_NEW_PROCESS_GROUP,
                }
            else:
                command_args = ["/bin/sh", "-c", command]
                process_options = {"start_new_session": True}
            process = subprocess.Popen(
                command_args,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                errors="replace",
                bufsize=1,
                **process_options,
            )
            stdout_thread = threading.Thread(
                target=pump, args=(process.stdout, "stdout"), daemon=True
            )
            stderr_thread = threading.Thread(
                target=pump, args=(process.stderr, "stderr"), daemon=True
            )
            stdout_thread.start()
            stderr_thread.start()

            timeout = max(1.0, min(120.0, float(timeout_ms) / 1000.0))
            try:
                code = process.wait(timeout=timeout)
                error = ""
            except subprocess.TimeoutExpired:
                stop_process_tree(process)
                try:
                    process.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    stop_process_tree(process, force=True)
                    process.wait(timeout=2)
                code = -1
                error = "command timed out"

            stdout_thread.join(timeout=2)
            stderr_thread.join(timeout=2)
            result = {
                "type": "result",
                "requestId": request_id,
                "code": code,
            }
            if error:
                result["error"] = error
            self.client.send_json(result)
        except Exception as error:
            if process and process.poll() is None:
                stop_process_tree(process, force=True)
            try:
                self.client.send_json({
                    "type": "result",
                    "requestId": request_id,
                    "code": -1,
                    "error": str(error),
                })
            except Exception:
                pass
        finally:
            self.command_slots.release()

    def _handle_message(self, message):
        if message.get("type") != "exec":
            return
        request_id = str(message.get("requestId") or "").strip()
        command = str(message.get("command") or "")
        if not request_id:
            return
        if not command.strip():
            self.client.send_json({
                "type": "result",
                "requestId": request_id,
                "code": -1,
                "error": "empty command",
            })
            return
        if len(command) > MAX_COMMAND_LENGTH:
            self.client.send_json({
                "type": "result",
                "requestId": request_id,
                "code": -1,
                "error": "command too long",
            })
            return
        timeout_ms = int(message.get("timeoutMs") or 30000)
        threading.Thread(
            target=self._execute,
            args=(request_id, command, timeout_ms),
            daemon=True,
        ).start()

    def _run_connection(self):
        self.client = WebSocketClient(
            self.config["relay_url"],
            self.config["device_token"],
            self.config.get("ca_file") or None,
        )
        self.client.connect()
        self.connection_open = True
        self.client.send_json({
            "type": "hello",
            "deviceId": self.config["device_id"],
            "version": VERSION,
            "hostname": socket.gethostname(),
        })
        logging.info("registered device %s", self.config["device_id"])
        self._send_log("agent connected, version %s" % VERSION)

        heartbeat_seconds = max(
            5.0, float(self.config.get("heartbeat_seconds", 20))
        )
        last_heartbeat = 0.0
        while not self.stop_event.is_set():
            now = time.monotonic()
            if now - last_heartbeat >= heartbeat_seconds:
                self.client.send_json({
                    "type": "heartbeat",
                    "version": VERSION,
                    "uptime": int(time.time() - self.started_at),
                })
                last_heartbeat = now
            message = self.client.recv_json(timeout=1)
            if message:
                self._handle_message(message)

    def run(self):
        delay = 1.0
        while not self.stop_event.is_set():
            try:
                self._run_connection()
                delay = 1.0
            except Exception as error:
                logging.warning("relay connection failed: %s", error)
            finally:
                self.connection_open = False
                if self.client:
                    self.client.close()
                    self.client = None
            if self.stop_event.wait(delay + random.uniform(0, 1)):
                break
            delay = min(30.0, delay * 2)

    def stop(self, *_):
        self.stop_event.set()


def load_config(path):
    with open(path, "r", encoding="utf-8") as handle:
        config = json.load(handle)
    if not str(config.get("relay_url") or "").strip():
        raise ValueError("missing config value: relay_url")
    if not str(config.get("device_id") or "").strip():
        config["device_id"] = derive_device_id()
    config["device_token"] = str(config.get("device_token") or "").strip()
    return config


def main():
    configure_logging()
    parser = argparse.ArgumentParser(description="CocoPi cloud device agent")
    parser.add_argument("--config", default=DEFAULT_CONFIG_PATH)
    args = parser.parse_args()

    try:
        config = load_config(args.config)
    except Exception as error:
        logging.error("could not load %s: %s", args.config, error)
        return 1

    if not config["device_token"]:
        logging.warning(
            "device_token is empty; relay must explicitly allow anonymous mode"
        )

    try:
        mode = os.stat(args.config).st_mode
        if mode & 0o077:
            logging.warning(
                "%s is readable by group/others; use chmod 600", args.config
            )
    except OSError:
        pass

    agent = CocoPiAgent(config)
    signal.signal(signal.SIGTERM, agent.stop)
    signal.signal(signal.SIGINT, agent.stop)
    logging.info("CocoPi Agent %s starting", VERSION)
    agent.run()
    logging.info("CocoPi Agent stopped")
    return 0


if __name__ == "__main__":
    sys.exit(main())
