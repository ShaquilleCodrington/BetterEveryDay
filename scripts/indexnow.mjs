// ======================================================
// scripts/indexnow.mjs          (added 2026-12-14)
// ------------------------------------------------------
// Tells Bing (and through it ChatGPT search and Copilot),
// Yandex, Naver and Seznam that the public pages changed,
// so they re-read them within hours instead of weeks.
// Uses the IndexNow protocol (https://www.indexnow.org).
//
// Run AFTER Cloudflare has deployed the new version:
//   node scripts/indexnow.mjs
//
// The key file public/bb5dc4d5c8ba97afb58b7a6f86b511ea.txt proves the
// site is ours. Keep that file; IndexNow reads it.
// ======================================================

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const KEY = "bb5dc4d5c8ba97afb58b7a6f86b511ea";
const HOST = "bettereveryday.study";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sitemap = readFileSync(join(root, "public", "sitemap.xml"), "utf8");
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
});

// 200 = accepted, 202 = accepted and the key check is pending.
console.log(`IndexNow: sent ${urlList.length} addresses, answer ${res.status} ${res.statusText}`);
if (!res.ok && res.status !== 202) process.exitCode = 1;
