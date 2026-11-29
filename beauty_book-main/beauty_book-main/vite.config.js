import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';

function normalizeSupabaseUrl(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return trimmed.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const cleanUrl = normalizeSupabaseUrl(rawUrl);
  const anonKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';

  return {
    plugins: [react()],
    resolve: { dedupe:['react','react-dom'], alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    envPrefix: ['VITE_', 'SUPABASE_'],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(cleanUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(anonKey),
      'import.meta.env.SUPABASE_URL': JSON.stringify(cleanUrl),
      'import.meta.env.SUPABASE_ANON_KEY': JSON.stringify(anonKey),
    },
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
