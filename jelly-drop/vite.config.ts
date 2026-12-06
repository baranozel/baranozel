import { defineConfig } from 'vite';

export default defineConfig({
  // Capacitor için göreli yollar (file:// / capacitor:// uyumu)
  base: './',
  build: { target: 'es2020', outDir: 'dist' },
});
