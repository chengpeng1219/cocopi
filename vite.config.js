import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleAiRequest } from './server/aiProxy.js';
import { handleDeviceSshRequest } from './server/deviceSsh.js';
import { handleDebugLogRequest } from './server/debugLog.js';
import { handleAppSquareRequest } from './server/appSquare.js';

function cocopiAiProxyPlugin(env) {
  const appSquareEnv = {
    ...env,
    ...(env.APP_SQUARE_ADMIN_TOKEN
      ? {}
      : process.env.APP_SQUARE_ADMIN_TOKEN
        ? { APP_SQUARE_ADMIN_TOKEN: process.env.APP_SQUARE_ADMIN_TOKEN }
        : { APP_SQUARE_ADMIN_TOKEN: 'cocopi-local-review' })
  };
  const registerApiMiddleware = (server) => {
    server.middlewares.use('/api/app-square', (req, res) => {
      handleAppSquareRequest(req, res, {
        env: { ...process.env, ...appSquareEnv }
      }).catch((error) => {
        console.error('[app-square] dev middleware error', error);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      });
    });
    server.middlewares.use('/api/ai', (req, res) => {
      handleAiRequest(req, res, { env }).catch((error) => {
        console.error('[ai-proxy] dev middleware error', error);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      });
    });
    server.middlewares.use('/api/device/ssh', (req, res) => {
      handleDeviceSshRequest(req, res, { env }).catch((error) => {
        console.error('[device-ssh] dev middleware error', error);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      });
    });
    server.middlewares.use('/api/debug-log', (req, res) => {
      handleDebugLogRequest(req, res, { env }).catch((error) => {
        console.error('[debug-log] dev middleware error', error);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      });
    });
  };

  return {
    name: 'cocopi-ai-proxy',
    configureServer: registerApiMiddleware,
    configurePreviewServer: registerApiMiddleware
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), tailwindcss(), cocopiAiProxyPlugin(env)],
    server: {
      port: 5173,
      open: true,
      watch: {
        ignored: ['**/.maixpy/**', '**/logs/**']
      }
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/blockly/')) return 'blockly';
            if (id.includes('/node_modules/three/')) return 'three';
            if (id.includes('/node_modules/@yume-chan/')) return 'webadb';
            if (id.includes('/node_modules/react')) return 'react-vendor';
          }
        }
      }
    }
  };
});
