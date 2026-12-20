import { defineConfig } from 'vite';
import { attachMultiplayer } from './src/online-server';
export default defineConfig({
  base: './',
  plugins:[{name:'retro-flag-online',configureServer(server){if(server.httpServer)attachMultiplayer(server.httpServer as import('node:http').Server);},configurePreviewServer(server){attachMultiplayer(server.httpServer as import('node:http').Server);}}],
  build: { chunkSizeWarningLimit: 1600 },
});
