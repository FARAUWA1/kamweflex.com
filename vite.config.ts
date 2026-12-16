import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function stripApkFromHostingDistPlugin(): Plugin {
  const outDir = path.resolve(import.meta.dirname, 'dist');
  const scrubDir = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scrubDir(fullPath);
      } else if (/\.(apk|aab)$/i.test(entry.name)) {
        fs.unlinkSync(fullPath);
      }
    }
  };
  return {
    name: 'strip-apk-from-hosting-dist',
    closeBundle() {
      scrubDir(outDir);
      if (fs.existsSync(outDir)) {
        fs.writeFileSync(
          path.join(outDir, 'admin-panel-manifest.json'),
          JSON.stringify({adminOnly: true, entry: '/admin-panel.html'}, null, 2) + '\n',
        );
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), stripApkFromHostingDistPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
    dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  },
  build: {
    target: 'es2020',
    minify: 'esbuild',
      cssMinify: true,
      sourcemap: false,
      assetsInlineLimit: 4096,
      chunkSizeWarningLimit: 900,
      rolldownOptions: {
        input: {
          main: path.resolve(import.meta.dirname, 'index.html'),
          admin: path.resolve(import.meta.dirname, 'admin-panel.html'),
        },
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-firebase',
                test: /node_modules[\\/](firebase|@firebase)[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-livekit',
                test: /node_modules[\\/]livekit-client[\\/]/,
                priority: 22,
              },
              {
                name: 'vendor-charts',
                test: /node_modules[\\/](recharts|d3-.*|victory-vendor)[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 15,
              },
            ],
          },
        },
      },
    },
    optimizeDeps: {
      noDiscovery: true,
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'firebase/messaging',
        'firebase/storage',
        'lucide-react',
        'recharts',
      ],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var or control-plane runtime.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr:
        process.env.DISABLE_HMR !== 'true' && !process.env.CONTROL_PLANE_PORT,
      // Disable file watching when DISABLE_HMR is true (or in AI Studio) to speed boot and save CPU.
      watch:
        process.env.DISABLE_HMR === 'true' || Boolean(process.env.CONTROL_PLANE_PORT)
          ? null
          : {
              ignored: ['**/android/**', '**/uploads/**', '**/dist/**', '**/.git/**', '**/public/*.apk'],
            },
  },
});
