import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const REQUIRED = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_TMDB_PROXY_URL'];

export default defineConfig(({ command, mode }) => {
  // These are inlined at build time: without them the build would succeed and the deployed app would not start.
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const missing = REQUIRED.filter((name) => !env[name]);
  if (command === 'build' && missing.length > 0) {
    throw new Error(`Missing ${missing.join(', ')}. Set them in .env, or in the build variables of the host.`);
  }
  return { plugins: [react()] };
});
