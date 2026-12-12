import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

import { cloudflare } from "@cloudflare/vite-plugin";

const base = process.env.GITHUB_PAGES === 'true' ? '/HolidayGoWhere/' : '/'

export default defineConfig({
  base,
  build: {
    rollupOptions: {
      output: {
        // 只把 Leaflet 本身放進 map-vendor；React 另外拆開，否則會被一起拉進 map-vendor，首頁就得先下載整包地圖程式
        manualChunks(id) {
          if (/[\\/]node_modules[\\/](leaflet|react-leaflet|@react-leaflet)[\\/]/.test(id)) return 'map-vendor'
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react-vendor'
        },
      },
    },
  },
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['favicon.png', 'favicon.svg'],
    workbox: {
      maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      clientsClaim: true,
      skipWaiting: true,
      globIgnores: [
        '**/data/*.json',
        '**/places-north-*.js',
        '**/places-central-*.js',
        '**/places-south-*.js',
        '**/places-east-*.js',
        '**/places-islands-*.js',
        '**/restaurants-osm-*.js',
        '**/restaurants-osm-*.json'
      ],
      runtimeCaching: [
        {
          urlPattern: /\/data\/(places|restaurants|health-advisories|medical-facilities|rescue-supplies|webcams).*\.json$/,
          handler: 'StaleWhileRevalidate',
          options: {
            cacheName: 'holiday-public-data',
            expiration: {
              maxEntries: 24,
              maxAgeSeconds: 24 * 60 * 60
            }
          }
        }
      ]
    },
    manifest: {
      name: '假日去哪兒｜親子旅遊地圖',
      short_name: '假日去哪兒',
      lang: 'zh-Hant',
      dir: 'ltr',
      description: '幫家長快速找到適合孩子的假日景點',
      theme_color: '#fff8ec',
      background_color: '#fff8ec',
      display: 'standalone',
      start_url: base,
      scope: base,
      icons: [
        {
          src: `${base}pwa-192x192.png`,
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any maskable'
        },
        {
          src: `${base}pwa-512x512.png`,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable'
        }
      ]
    }
  }), cloudflare()]
})
