import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

function copyMinimalAdminAssetsPlugin(): Plugin {
  const rootDir = import.meta.dirname;
  const outDir = path.resolve(rootDir, 'android-admin/app/src/main/assets/admin-panel');
  const requiredPublicFiles = [
    'favicon.ico',
    'favicon.png',
    'images/kamweflex-logo.png',
    'covers/default-cover.svg',
    'artists/default-avatar.svg',
    'videos/default-poster.svg',
    'assets/aistudio/kamweflex_logo_transparent_under200kb_080900_3ba1cb22.webp',
  ];

  return {
    name: 'copy-minimal-admin-assets',
    closeBundle() {
      for (const rel of requiredPublicFiles) {
        const src = path.join(rootDir, 'public', rel);
        const dest = path.join(outDir, rel);
        if (fs.existsSync(src)) {
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(src, dest);
        }
      }
      fs.writeFileSync(
        path.join(outDir, 'admin-panel-manifest.json'),
        JSON.stringify({ adminOnly: true, entry: '/admin-panel.html' }, null, 2) + '\n',
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), copyMinimalAdminAssetsPlugin()],
  publicDir: false,
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
    dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  },
  build: {
    outDir: path.resolve(import.meta.dirname, 'android-admin/app/src/main/assets/admin-panel'),
    emptyOutDir: true,
    target: 'es2020',
    minify: 'esbuild',
    cssMinify: true,
    sourcemap: false,
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      input: {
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
});
