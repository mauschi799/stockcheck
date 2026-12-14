import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        // Lokal kann Port 5000 belegt sein (macOS AirPlay): Ziel per API_TARGET überschreibbar
        target: process.env.API_TARGET || 'http://localhost:5000',
        changeOrigin: true
      }
    }
  }
})
