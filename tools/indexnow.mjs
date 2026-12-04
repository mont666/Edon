#!/usr/bin/env node
// Tells IndexNow search engines (Bing, and through it ChatGPT search and Copilot) about the site's pages.
// Run after every deploy:  node tools/indexnow.mjs            (all URLs from site/sitemap.xml)
//                          node tools/indexnow.mjs <url> ...  (only these)
// Google does not use IndexNow: for Google, submit sitemap.xml in Search Console (see marketing/ZAPUSK.md).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(ROOT, 'data/site.json'), 'utf8'));
const { domain, indexNowKey: key } = cfg;
if (!domain || !key) { console.error('indexnow: data/site.json needs domain and indexNowKey'); process.exit(1); }

const args = process.argv.slice(2);
const urls = args.length ? args
  : [...readFileSync(join(ROOT, 'site/sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);

// IndexNow checks the key file on our host; without it the submission is rejected with 403.
const keyLocation = `${domain}/${key}.txt`;
const live = await fetch(keyLocation).then(r => (r.ok ? r.text() : '')).catch(() => '');
if (live.trim() !== key) { console.error(`indexnow: ${keyLocation} is not live yet, deploy the site first`); process.exit(1); }

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(domain).host, key, keyLocation, urlList: urls }),
});
const meaning = { 200: 'accepted', 202: 'accepted, key check pending', 400: 'bad request', 403: 'key not valid', 422: 'URLs not on this host', 429: 'too many requests, try later' };
console.log(`indexnow: HTTP ${res.status} (${meaning[res.status] || 'unexpected'}) for ${urls.length} URLs`);
if (res.status >= 300) { console.error(await res.text()); process.exit(1); }
