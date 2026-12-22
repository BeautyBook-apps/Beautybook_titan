import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  const rawSupabaseUrl = process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    env.VITE_SUPABASE_URL ||
    env.SUPABASE_URL ||
    'https://vimusrczrjvefsbljtmf.supabase.co';
  const cleanSupabaseUrl = String(rawSupabaseUrl).trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');

  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    env.SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZpbXVzcmN6cmp2ZWZzYmxqdG1mIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5ODg1MDksImV4cCI6MjA5NzU2NDUwOX0.2fSiqWfYKs3fadwRkS9Nvdq9b9JqnsmtMTHg-wN5m6k';

  const shopifyDomain = (
    process.env.VITE_SHOPIFY_DOMAIN ||
    process.env.SHOPIFY_DOMAIN ||
    env.VITE_SHOPIFY_DOMAIN ||
    env.SHOPIFY_DOMAIN ||
    'y904yr-0a.myshopify.com'
  ).replace(/^https?:\/\//i, '').replace(/\/+$/, '');

  const shopifyToken = (
    process.env.VITE_SHOPIFY_STOREFRONT_TOKEN ||
    process.env.SHOPIFY_STOREFRONT_TOKEN ||
    env.VITE_SHOPIFY_STOREFRONT_TOKEN ||
    env.SHOPIFY_STOREFRONT_TOKEN ||
    '363d294fe3d2e6454d34fb3b7e56558f'
  );

  return {
    plugins: [react(), {
      name: 'beautybook-build-marker',
      transformIndexHtml() {
        const revision = process.env.COMMIT_REF || process.env.VERCEL_GIT_COMMIT_SHA || '';
        return [{ tag: 'meta', attrs: { name: 'beautybook-build', content: /^[a-f0-9]{7,40}$/i.test(revision) ? revision : 'local' }, injectTo: 'head' }];
      },
    }],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(cleanSupabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(supabaseAnonKey),
      'import.meta.env.VITE_SHOPIFY_DOMAIN': JSON.stringify(shopifyDomain),
      'import.meta.env.VITE_SHOPIFY_STOREFRONT_TOKEN': JSON.stringify(shopifyToken),
    },
    resolve: { dedupe:['react','react-dom'], alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      fs: { deny: ['.env', '.env.*', '**/.maria_key', '**/*.key', '**/*.pem', '**/backend/**'] },
      host: 'localhost',
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': { target: env.LOCAL_BACKEND_URL || 'http://127.0.0.1:3000', changeOrigin: true },
      }
    },
    build: { sourcemap: false },
  };
});
