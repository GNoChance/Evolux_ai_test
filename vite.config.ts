import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { HORS_APP } from './src/pwa/exclusions';
// @ts-expect-error module JS sans déclaration de types
import { pluginVersion } from './scripts/lib/version.mjs';

// Fond de la DA (Crème Lumière) : sert pour le manifest et la barre d'état.
const CREME = '#F6F3DE';
const PRUNE = '#830034';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    pluginVersion(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon-180.png'],
      manifest: {
        name: 'Evolux — gestion de restaurant',
        short_name: 'Evolux',
        description: 'Stock, réception, planning et HACCP dans une seule appli.',
        lang: 'fr',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        orientation: 'any',
        theme_color: PRUNE,
        background_color: CREME,
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        // Faux site du resto et script d'intégration : jamais remplacés par l'app.
        navigateFallbackDenylist: HORS_APP,
        // Une nouvelle version prend la main dès qu'elle est installée (démo : un rechargement suffit).
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            // Assets statiques (polices, images, scripts hors précache) : Cache First.
            urlPattern: ({ request }) => ['style', 'script', 'font', 'image'].includes(request.destination),
            handler: 'CacheFirst',
            options: { cacheName: 'evolux-assets', expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
          {
            // Données dynamiques (future API) : Network First avec repli sur le cache.
            urlPattern: ({ url }) => url.pathname.startsWith('/api/') || url.hostname.endsWith('.supabase.co'),
            handler: 'NetworkFirst',
            options: { cacheName: 'evolux-data', networkTimeoutSeconds: 4, expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 7 } },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  test: { environment: 'node' },
});
