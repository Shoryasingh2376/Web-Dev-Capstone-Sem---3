import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ root: "client", plugins: [react()], server: { port: 5190, strictPort: true, proxy: { '/api': 'http://localhost:5200', '/products': 'http://localhost:5200', '/socket.io': { target: 'http://localhost:5200', ws: true } } } });
