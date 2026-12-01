# CocoPi Device Agent

This is a userspace prototype for connecting an existing CocoPi/MaixCAM device
to the portal without rebuilding or reflashing firmware.

It connects outbound to:

```text
wss://YOUR_PORTAL/api/device/relay
```

No inbound device port, public IP, router port forwarding, or school VPN is
required.

## Minimal trusted-pilot mode

If authentication is intentionally out of scope, use this mode:

Server `.env.local`:

```dotenv
COCOPI_DEVICE_TOKEN=
COCOPI_RELAY_ALLOW_ANONYMOUS=1
```

Device `/etc/cocopi-agent.json` only needs:

```json
{
  "relay_url": "wss://cocopi.example.com/api/device/relay",
  "heartbeat_seconds": 20,
  "max_concurrent_commands": 4
}
```

The agent generates a stable `device_id` from the device machine ID and still
uses it for cloud routing. Every physical device gets a different automatic ID.

This mode has no authentication. Anyone who can reach the relay endpoint can
register a fake device and send commands to real devices. Use it only for a
temporary, non-public pilot.

## What the agent does

- Connects over TLS/WSS
- Authenticates with `COCOPI_DEVICE_TOKEN`
- Registers `device_id`
- Sends heartbeats
- Reconnects automatically
- Accepts authenticated command requests
- Streams stdout/stderr
- Reports its version and hostname

The cloud relay is responsible for device registration, authorization,
session policy, credential rotation, and audit. Signed OTA and mTLS are not
implemented in this prototype.

## 1. Configure the cloud server

For authenticated mode, generate a long random token:

```bash
openssl rand -hex 32
```

Put it into the server `.env.local`:

```dotenv
COCOPI_DEVICE_TOKEN=the-generated-token
```

Install dependencies and restart the API:

```bash
npm ci
sudo systemctl restart cocopi-portal
```

Update Nginx using the repository `nginx.conf` or
`nginx.https.conf.example`, which already include the WebSocket upgrade
location for `/api/device/relay`.

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 2. Copy files to the device

The device must have reachable SSH. From the development computer:

```powershell
scp -r .\device-agent root@192.168.0.64:/root/
ssh root@192.168.0.64
```

On the device:

```bash
cd /root/device-agent
sh install.sh
```

The first run creates:

```text
/opt/cocopi-agent/cocopi_agent.py
/etc/cocopi-agent.json
/etc/systemd/system/cocopi-agent.service
```

## 3. Edit the device configuration

```bash
vi /etc/cocopi-agent.json
chmod 600 /etc/cocopi-agent.json
```

Example:

```json
{
  "relay_url": "wss://cocopi.example.com/api/device/relay",
  "device_id": "cocopi-lab-001",
  "device_token": "the-same-token-as-the-server",
  "heartbeat_seconds": 20,
  "max_concurrent_commands": 4
}
```

Use a unique `device_id` for every device.

## 4. Start the service

```bash
cd /root/device-agent
sh install.sh
systemctl status cocopi-agent --no-pager
journalctl -u cocopi-agent -f
```

On success, logs should contain:

```text
connected to relay
registered device cocopi-lab-001
```

The service is enabled at boot. This does not modify firmware and survives a
normal reboot. It is removed by reflashing or factory resetting the device.

## 5. Verify from the cloud

List online devices:

```bash
curl -H "Authorization: Bearer YOUR_TOKEN" \
  https://cocopi.example.com/api/device/relay/devices
```

Execute a command:

```bash
curl -X POST \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"deviceId":"cocopi-lab-001","command":"uname -a","timeoutMs":10000}' \
  https://cocopi.example.com/api/device/relay/exec
```

## Security notes

This prototype uses one shared relay token and arbitrary Shell execution. It is
suitable for a controlled pilot only.

Before production:

- Replace the shared token with per-device credentials or mTLS
- Add user/school authorization before allowing relay execution
- Add per-device allowlists and audit logs
- Add signed OTA with rollback
- Add certificate rotation and revocation
- Restrict or remove arbitrary root Shell access
