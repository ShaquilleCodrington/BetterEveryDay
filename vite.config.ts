import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  
  base: './',
  //force local cache
  cacheDir: path.resolve(import.meta.dirname, 'node_modules/.vite'),

  // 2026-12-03: the dev server always uses port 5173, the address the
  // Electron dev window (npm run electron:dev) loads. If something else
  // already holds 5173 (often an old dev server still running), Vite now
  // stops with "Port 5173 is in use" instead of quietly moving to 5174
  // while the window and browser keep showing the old server.
  // usePolling checks files for changes on a timer, so every save shows
  // up even when the operating system's change events are missed.
  server: {
    port: 5173,
    strictPort: true,
    watch: {
      usePolling: true,
      interval: 300,
    },
  },

  build: {
    rolldownOptions: {
      output: {
        // Put large libraries in their own JavaScript files.
        // Stylesheets are not matched, so styles stay as they were.
        codeSplitting: {
          groups: [
            // Firestore is listed first so it gets its own file.
            { name: 'firestore', priority: 2, test: /node_modules[\\/](@firebase[\\/](firestore|webchannel-wrapper)|firebase[\\/]firestore)[\\/].*\.[cm]?js$/ },
            { name: 'firebase', priority: 1, test: /node_modules[\\/]@?firebase[\\/].*\.[cm]?js$/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/].*\.[cm]?js$/ },
            { name: 'sign-in', test: /node_modules[\\/](@firebase-oss|libphonenumber-js|zod|nanostores|@nanostores|@radix-ui|@tanstack)[\\/].*\.[cm]?js$/ },
          ],
        },
      },
    },
  },
})