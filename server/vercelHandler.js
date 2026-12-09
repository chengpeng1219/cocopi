import { handleAiRequest } from './aiProxy.js';
import { handleDeviceSshRequest } from './deviceSsh.js';
import { handleAppSquareRequest } from './appSquare.js';

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function getRequestPath(req) {
  const rawUrl = String(req.url || '');
  try {
    const pathname = new URL(rawUrl, 'http://localhost').pathname;
    if (pathname.startsWith('/api/') && !pathname.includes('[')) {
      return pathname;
    }
  } catch (_) {
    // Fall through to the catch-all route parameter.
  }

  const routePath = Array.isArray(req.query?.path)
    ? req.query.path.join('/')
    : String(req.query?.path || '');
  return routePath ? `/api/${routePath}` : '/api';
}

export async function handleVercelRequest(req, res) {
  const pathname = getRequestPath(req);
  req.url = pathname;

  try {
    if (pathname === '/api/app-square' || pathname.startsWith('/api/app-square/')) {
      if (
        process.env.VERCEL &&
        !process.env.APP_SQUARE_DATABASE_URL &&
        !process.env.DATABASE_URL
      ) {
        sendJson(res, 503, {
          error: 'Vercel 部署需要配置 APP_SQUARE_DATABASE_URL',
          code: 'APP_SQUARE_DATABASE_REQUIRED'
        });
        return;
      }
      await handleAppSquareRequest(req, res);
      return;
    }

    if (pathname === '/api/ai' || pathname.startsWith('/api/ai/')) {
      await handleAiRequest(req, res);
      return;
    }

    if (
      pathname === '/api/device/ssh' ||
      pathname.startsWith('/api/device/ssh/')
    ) {
      await handleDeviceSshRequest(req, res);
      return;
    }

    if (
      pathname === '/api/device/relay' ||
      pathname.startsWith('/api/device/relay/')
    ) {
      sendJson(res, 501, {
        error: 'Vercel Serverless Functions do not support the persistent device relay.',
        code: 'DEVICE_RELAY_UNSUPPORTED'
      });
      return;
    }

    if (pathname === '/api/debug-log') {
      sendJson(res, 200, {
        saved: 0,
        disabled: true,
        reason: 'Server-side debug log files are not available on Vercel.'
      });
      return;
    }

    sendJson(res, 404, { error: 'Not Found' });
  } catch (error) {
    console.error('[vercel-api] unhandled error', error);
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'Internal Server Error' });
    }
  }
}
