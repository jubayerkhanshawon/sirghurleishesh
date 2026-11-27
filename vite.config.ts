import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const siteUrl = (() => {
  const configuredUrl =
    process.env.VITE_SITE_URL ||
    process.env.VITE_VERCEL_PROJECT_PRODUCTION_URL ||
    'https://sirghurleishesh.vercel.app';
  const normalizedUrl = configuredUrl.includes('://')
    ? configuredUrl
    : `https://${configuredUrl}`;
  const parsedUrl = new URL(normalizedUrl);
  if (parsedUrl.protocol !== 'https:') {
    throw new Error('VITE_SITE_URL must use HTTPS.');
  }
  return parsedUrl.origin;
})();

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-production-seo-urls',
        transformIndexHtml(html) {
          const escapedSiteUrl = siteUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
          const escapedImageUrl = `${siteUrl}/og-image.png`.replace(/&/g, '&amp;');
          return html
            .replace('<!-- SEO_URL_TAGS -->', `
    <link rel="canonical" href="${escapedSiteUrl}/" />
    <meta property="og:url" content="${escapedSiteUrl}/" />
    <meta property="og:image" content="${escapedImageUrl}" />
    <meta property="og:image:secure_url" content="${escapedImageUrl}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Sir Ghurlei Shesh! — a 3D classroom stealth game with a chalkboard, exam subjects, and a classroom desk." />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${escapedImageUrl}" />
    <meta name="twitter:image:alt" content="Sir Ghurlei Shesh! — a 3D classroom stealth game." />`)
            .replaceAll('__SEO_SITE_URL__', siteUrl)
            .replaceAll('__SEO_OG_IMAGE__', `${siteUrl}/og-image.png`);
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
