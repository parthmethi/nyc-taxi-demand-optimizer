import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (_err, _req, res) => {
            if (!res.headersSent) {
              res.writeHead(200, {
                'Content-Type': 'application/json',
                'X-Proxy-Offline': 'true',
              });
            }
            res.end(
              JSON.stringify({
                connected: false,
                status: 'disconnected',
                httpStatus: 503,
                message: 'FastAPI server on 127.0.0.1:8000 is not reachable yet.',
              })
            );
          });
        },
      },
    },
  },
});
