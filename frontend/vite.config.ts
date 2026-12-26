import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function prodAssetPreloadPlugin(): Plugin {
  return {
    name: 'lovory-prod-preload',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'link',
          attrs: {
            rel: 'preconnect',
            href: 'https://rcc-lovory.oss-cn-hangzhou.aliyuncs.com',
            crossorigin: '',
          },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: {
            rel: 'dns-prefetch',
            href: 'https://rcc-lovory.oss-cn-hangzhou.aliyuncs.com',
          },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: {
            rel: 'preload',
            as: 'fetch',
            href: '/api/assets/models/lovory_cottage.glb',
            crossorigin: 'anonymous',
          },
          injectTo: 'head',
        },
      ];
    },
  };
}

export default defineConfig({
  plugins: [react(), prodAssetPreloadPlugin()],
  worker: {
    format: 'es',
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:32959',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'framer-motion'],
          'vendor-three': ['three', '@react-three/fiber', '@react-three/drei'],
          'vendor-post': ['@react-three/postprocessing', 'postprocessing'],
        },
      },
    },
  },
  optimizeDeps: {
    exclude: ['@imgly/background-removal', 'onnxruntime-web'],
  },
});
