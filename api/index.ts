import type { IncomingMessage, ServerResponse } from 'http';

export const config = {
  api: {
    bodyParser: false,
  },
};

let cachedAppPromise: Promise<any> | null = null;

async function getApp() {
  if (!cachedAppPromise) {
    cachedAppPromise = import('../src/server/createApp.js')
      .then(({ createServerApp }) => createServerApp({ serverless: true }))
      .then(({ app }) => app)
      .catch((err) => {
        cachedAppPromise = null;
        throw err;
      });
  }
  return cachedAppPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (err: any) {
    console.error('[Vercel API Handler] Initialization error:', err?.message || err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          ok: false,
          code: 'SERVER_INIT_FAILED',
          error: 'Backend API initialization failed.',
        })
      );
    }
  }
}
