import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    tailwindcss(),
    ...(command === 'build'
      ? [
          VitePWA({
            registerType: 'autoUpdate',
            devOptions: {
              enabled: false,
            },
      includeAssets: [
        'favicon.ico',
        'icon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-maskable-512x512.png',
      ],
      manifest: {
        name: 'Parsa Vakili — Portfolio & Hardware Store',
        short_name: 'Parsa Store',
        description:
          'Embedded Systems, Automotive Electronics (CAN/STM32), Altium PCB Design portfolio & direct hardware store.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#03110E',
        background_color: '#02040a',
        categories: ['shopping', 'technology', 'engineering'],
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/manifest\.webmanifest$/],
        // Keep rarely-used, heavyweight experiences and media out of the install/update
        // precache. Images are cached lazily via runtimeCaching; videos stream directly.
        globIgnores: [
          '**/Parsa_Vakili_Resume.pdf',
          '**/*.woff2',
          '**/*.mp4',
          '**/*.webm',
          'assets/aistudio/**',
          '**/assets/aistudio/**',
          // Admin-only panels (never needed by public visitors)
          '**/assets/*Admin*.js',
          '**/assets/SiteHealthTreePanel-*.js',
          '**/assets/CmsCollectionManager-*.js',
          '**/assets/StoreAlertsPaymentManager-*.js',
          '**/assets/ShopAnalyticsCouponsManager-*.js',
          // Heavy lazy AI, diagram, math, export, and 3D chunks
          '**/assets/AiAssistantWidget-*.js',
          '**/assets/AiAssistantDialog-*.js',
          '**/assets/ArtifactPreviewPanel-*.js',
          '**/assets/SpiderCrawlPanel-*.js',
          '**/assets/DebugInspectorPanel-*.js',
          '**/assets/DocumentDeliverableCard-*.js',
          '**/assets/ByokSettingsSection-*.js',
          '**/assets/ToolsControlMenuContent-*.js',
          '**/assets/ModelSelectorMenuContent-*.js',
          '**/assets/SlashCommandMenu-*.js',
          '**/assets/externalCatalog-*.js',
          '**/assets/chatOrchestrationRunner-*.js',
          '**/assets/ChatOverlays-*.js',
          '**/assets/HistoryDrawer-*.js',
          '**/assets/ProjectContextDrawer-*.js',
          '**/assets/PrivacyMemoryModal-*.js',
          '**/assets/InlineCanvasDrawer-*.js',
          '**/assets/VoiceMessageBubble-*.js',
          '**/assets/MarkdownRenderer-*.js',
          '**/assets/MathMarkdown-*.js',
          '**/assets/katex-*.js',
          '**/assets/*Diagram-*.js',
          '**/assets/*-definition-*.js',
          '**/assets/swimlanes-*.js',
          '**/assets/dagre-*.js',
          '**/assets/cytoscape.esm-*.js',
          '**/assets/cose-bilkent-*.js',
          '**/assets/d3-scale-*.js',
          '**/assets/bpmnIcons-*.js',
          '**/assets/graph-*.js',
          '**/assets/grid-*.js',
          '**/assets/render-*.js',
          '**/assets/elk-*.js',
          '**/assets/cynefin-*.js',
          '**/assets/mermaid.core-*.js',
          '**/assets/three-vendor-*.js',
          '**/assets/ElectronicsScene3D-*.js',
          '**/assets/MiniCcs3DViewer-*.js',
          '**/assets/MiniCcsAssembly-*.js',
          '**/assets/SpaceViewport-*.js',
          '**/assets/subjectModels-*.js',
          '**/assets/pptxgen.es-*.js',
          '**/assets/jspdf.es.min-*.js',
          '**/assets/html2canvas.esm-*.js',
          '**/assets/agenticDocumentExport-*.js',
          '**/assets/dist-*.js',
          '**/assets/index.es-*.js',
          '**/assets/purify.es-*.js',
        ],
        runtimeCaching: [
          {
            urlPattern: /^https?:\/\/[^/]+\/api\//i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /\/assets\/[A-Za-z0-9._-]+\.js$/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'pv-lazy-feature-cache',
              expiration: {
                maxEntries: 80,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            urlPattern: /\/assets\/aistudio\/.*\.(?:png|jpg|jpeg|webp)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'pv-aistudio-media-cache',
              expiration: {
                maxEntries: 40,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|webp|svg)$/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'pv-media-cache',
              expiration: {
                maxEntries: 90,
                maxAgeSeconds: 60 * 60 * 24 * 14,
              },
            },
          },
          {
            urlPattern: /(?:^https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)\/.*|\.(?:woff2|woff)(?:\?.*)?$)/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'pv-fonts-cache',
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
          }),
        ]
      : []),
  ],
  define: {
    ...(command === 'build' ? { 'process.env.NODE_ENV': JSON.stringify('production') } : {}),
    ...((process.env.VITE_LONG_AI_API_URL || process.env.LONG_AI_API_URL)
      ? {
          'import.meta.env.VITE_LONG_AI_API_URL': JSON.stringify(
            (process.env.VITE_LONG_AI_API_URL || process.env.LONG_AI_API_URL || '').trim()
          ),
        }
      : {}),
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'lucide-react',
      'zustand',
      'three',
      'three/addons/environments/RoomEnvironment.js',
      'three/addons/postprocessing/EffectComposer.js',
      'three/addons/postprocessing/OutputPass.js',
      'three/addons/postprocessing/RenderPass.js',
      'three/addons/postprocessing/ShaderPass.js',
      'three/addons/postprocessing/UnrealBloomPass.js',
    ],
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
    watch: {
      ignored: ['**/data/**', '**/.playwright-cli/**'],
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
  },
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    sourcemap: false,
    reportCompressedSize: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three-vendor';
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'firebase-vendor';
          }
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/lucide-react') || id.includes('node_modules/zustand')) {
            return 'ui-vendor';
          }
          return undefined;
        },
      },
    },
  },
}));
