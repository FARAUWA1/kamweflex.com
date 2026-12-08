import 'dotenv/config';
import { createServerApp } from './src/server/createApp.js';

createServerApp({
  serverless: false,
  attachDevVite: async (app, _server) => {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr =
      process.env.DISABLE_HMR === 'true' || Boolean(process.env.CONTROL_PLANE_PORT);
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : undefined,
        watch: disableHmr
          ? null
          : {
              ignored: ['**/android/**', '**/uploads/**', '**/dist/**', '**/.git/**', '**/public/*.apk'],
            },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  },
}).catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
