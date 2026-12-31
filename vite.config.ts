import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages servíruje aplikaci z podsložky se jménem repozitáře.
  base: command === 'build' || isPreview ? '/taborovy-jidelnicek/' : '/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Nová verze se aktivuje až po zavření aplikace, aby nikomu nezmizel rozepsaný formulář.
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
      manifest: {
        name: 'Táborový jídelníček',
        short_name: 'Jídelníček',
        description: 'Plánování jídel, alergií a nákupu pro tábor. Funguje offline.',
        lang: 'cs',
        display: 'standalone',
        start_url: '.',
        background_color: '#f3f6f9',
        theme_color: '#1f3f77',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
}));
