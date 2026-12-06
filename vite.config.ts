import { defineConfig } from 'vite';

const entries: Record<string, string> = {
  capture: 'src/content/main.ts',
  bridge: 'src/content/bridge.ts',
  worker: 'src/background/worker.ts',
};

export default defineConfig(({ command, mode }) => {
  if (command === 'serve') return {};
  return {
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      target: 'chrome126',
      outDir: 'dist',
      emptyOutDir: mode === 'capture',
      copyPublicDir: mode === 'capture',
      lib: {
        entry: entries[mode] ?? entries.capture!,
        name: 'GeminiTokenLens',
        formats: ['iife'],
        fileName: () => `${mode}.js`,
      },
    },
  };
});
