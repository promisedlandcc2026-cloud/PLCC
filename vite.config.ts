import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { buildVersionPlugin } from './buildVersion.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  // index.html reads %VITE_SITE_ORIGIN% (website redirect); unset = its Vercel default, without a build warning.
  if (env.VITE_SITE_ORIGIN === undefined) process.env.VITE_SITE_ORIGIN = '';
  return {
    server: {
      port: 3003,
      host: '0.0.0.0',
      proxy: {
        '/api': {
          target: 'http://localhost:5001',
          changeOrigin: true,
          // Frontend imports shared modules from api/_utils/*; those must be
          // served by Vite as JS, not proxied to the API (which returns JSON).
          bypass(req) {
            const url = req.url || '';
            if (
              url.includes('/api/_utils/') ||
              /\.(?:[cm]?[jt]sx?|mjs)(?:\?|$)/.test(url)
            ) {
              return url;
            }
          },
        },
      },
    },
    plugins: [react(), buildVersionPlugin('canaan')],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY || ''),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY || ''),
      // PLCC ONE suite addresses (api/_utils/plccOrigins.ts). Public URLs only; empty = Vercel default.
      'process.env.VITE_APP_URL': JSON.stringify(env.VITE_APP_URL || ''),
      'process.env.VITE_CHAT_ORIGIN': JSON.stringify(env.VITE_CHAT_ORIGIN || ''),
      'process.env.VITE_CONNECT_ORIGIN': JSON.stringify(env.VITE_CONNECT_ORIGIN || ''),
      'process.env.VITE_TITHE_URL': JSON.stringify(env.VITE_TITHE_URL || ''),
      'process.env.VITE_SITE_ORIGIN': JSON.stringify(env.VITE_SITE_ORIGIN || '')
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});
