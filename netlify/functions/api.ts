import serverless from 'serverless-http';
import { createServerApp } from '../../src/server/createApp.js';

type HandlerFn = (event: unknown, context: unknown) => Promise<unknown>;

let cachedHandlerPromise: Promise<HandlerFn> | null = null;

async function getHandler(): Promise<HandlerFn> {
  if (!cachedHandlerPromise) {
    cachedHandlerPromise = createServerApp({ serverless: true })
      .then(({ app }) =>
        serverless(app, {
          binary: [
            'audio/*',
            'video/*',
            'image/*',
            'application/octet-stream',
            'application/vnd.android.package-archive',
          ],
        }) as unknown as HandlerFn
      )
      .catch((err) => {
        cachedHandlerPromise = null;
        throw err;
      });
  }
  return cachedHandlerPromise;
}

export const handler = async (event: unknown, context: unknown) => {
  try {
    const fn = await getHandler();
    return await fn(event, context);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[Netlify API Handler] Initialization error:', message);
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify({
        ok: false,
        code: 'SERVER_INIT_FAILED',
        error: 'Backend API initialization failed.',
      }),
    };
  }
};
