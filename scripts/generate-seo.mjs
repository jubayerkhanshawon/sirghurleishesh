import {mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const configuredUrl =
  process.env.VITE_SITE_URL ||
  process.env.VITE_VERCEL_PROJECT_PRODUCTION_URL ||
  'https://sirghurleishesh.vercel.app';
const normalizedUrl = configuredUrl.includes('://')
  ? configuredUrl
  : `https://${configuredUrl}`;
const siteUrl = new URL(normalizedUrl);

if (siteUrl.protocol !== 'https:') {
  throw new Error('SEO site URL must use HTTPS.');
}

const origin = siteUrl.origin;
const escapeXml = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const outputDir = resolve('dist');

await mkdir(outputDir, {recursive: true});
await writeFile(
  resolve(outputDir, 'robots.txt'),
  `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`,
  'utf8'
);
await writeFile(
  resolve(outputDir, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${escapeXml(`${origin}/`)}</loc></url></urlset>\n`,
  'utf8'
);
