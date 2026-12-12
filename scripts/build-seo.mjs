// ======================================================
// scripts/build-seo.mjs         (added 2026-12-12)
// ------------------------------------------------------
// Builds the crawlable side of bettereveryday.study from
// scripts/seo/pages.mjs:
//
//   public/features/index.html            all features
//   public/features/<slug>/index.html     one page per feature
//   public/business/index.html            Business mode overview
//   public/business/<slug>/index.html     one page per business feature
//   public/sitemap.xml                    every public address
//   public/llms.txt                       plain summary for AI agents
//
// Run:  npm run seo   (also runs before every `npm run build`)
// The output is committed, so Cloudflare Pages needs no
// extra step. Plain HTML, no JavaScript: search engines and
// AI agents read it as-is.
// ======================================================

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE, TOGETHER, PERSONAL, BUSINESS, BUSINESS_OVERVIEW } from "./seo/pages.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const url = (path) => `${SITE.origin}${path}`;
const featurePath = (p) => `/features/${p.slug}/`;
const businessPath = (p) => (p.slug ? `/business/${p.slug}/` : "/business/");

function write(rel, text) {
  const file = join(pub, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function nav(current) {
  const link = (href, label) =>
    href === current ? `<span aria-current="page">${esc(label)}</span>` : `<a href="${href}">${esc(label)}</a>`;
  return `<nav class="seo-nav" aria-label="Features">
      <p><strong>Personal</strong> ${PERSONAL.map((p) => link(featurePath(p), p.name)).join(" ")}</p>
      <p><strong>Business</strong> ${link("/business/", "Overview")} ${BUSINESS.map((p) => link(businessPath(p), p.name)).join(" ")}</p>
    </nav>`;
}

function sectionHtml(s) {
  const paras = (s.paragraphs || []).map((t) => `<p>${esc(t)}</p>`).join("\n        ");
  const steps = s.steps ? `<ol>${s.steps.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : "";
  // 2026-12-12: index pages link each feature to its own page.
  const items = s.items
    ? `<ul class="seo-index">${s.items.map((i) => `<li><a href="${i.path}">${esc(i.name)}</a>: ${esc(i.summary)}</li>`).join("")}</ul>`
    : "";
  return `<section class="seo-block">
        <h2>${esc(s.heading)}</h2>
        ${paras}
        ${steps}
        ${items}
      </section>`;
}

function page({ path, page: p, crumbs }) {
  const canonical = url(path);
  const appLink = `${SITE.origin}/#/${p.appRoute}`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: p.title,
      description: p.summary,
      url: canonical,
      isPartOf: { "@type": "WebSite", name: SITE.name, url: `${SITE.origin}/` },
      about: {
        "@type": "SoftwareApplication",
        name: SITE.name,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        url: `${SITE.origin}/`,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        featureList: p.name,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.name,
        item: url(c.path),
      })),
    },
  ];
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${esc(p.title)}</title>
    <meta name="description" content="${esc(p.summary)}" />
    <link rel="canonical" href="${canonical}" />
    <link rel="icon" type="image/x-icon" href="/favicon.ico" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${SITE.name}" />
    <meta property="og:title" content="${esc(p.title)}" />
    <meta property="og:description" content="${esc(p.summary)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:image" content="${SITE.origin}/BetterEveryDayLogo.png" />
    <meta name="twitter:card" content="summary" />
    <link rel="stylesheet" href="/seo.css" />
    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  </head>
  <body>
    <!-- 2026-12-12: same modules as the website: panel bar, dark hero, brown
         features section with beige/brown blocks, charcoal footer. -->
    <div class="seo-shell">
    <header class="seo-header">
      <a class="seo-brand" href="/"><img src="/logo-wordmark-black.png" alt="${SITE.name}" width="160" height="32" /></a>
      <a class="seo-cta" href="${appLink}"><span class="seo-cta-long">${esc(p.name === "Features" ? "Open the app" : /^open /i.test(p.name) ? `Go to ${p.name} in the app` : `Open ${p.name} in the app`)}</span><span class="seo-cta-short">Open app</span></a>
    </header>
    <section class="seo-hero">
      <p class="seo-crumbs">${crumbs.map((c) => `<a href="${c.path}">${esc(c.name)}</a>`).join(" / ")}</p>
      <h1>${esc(p.name)}</h1>
      <p class="seo-lede">${esc(p.intro)}</p>
      <a class="seo-hero-button" href="${appLink}">${esc(p.name === "Features" ? "Try BetterEveryDay free" : `Try ${p.name} free`)}</a>
    </section>
    <main class="seo-features">
      ${p.sections.map(sectionHtml).join("\n      ")}
      <section class="seo-block">
        <h2>How it fits with the rest of BetterEveryDay</h2>
        <p>${esc(p.connects)}</p>
      </section>
    </main>
    <footer class="seo-footer">
      <img class="seo-footer-logo" src="/logo-wordmark-white.png" alt="${SITE.name}" width="200" height="40" />
      ${nav(path)}
      <p>${SITE.name} is free and open source under the <a href="https://www.gnu.org/licenses/agpl-3.0.html">AGPL-3.0</a>. <a href="${SITE.github}">Code on GitHub</a>. Built by ${esc(SITE.author)}.</p>
    </footer>
    </div>
  </body>
</html>
`;
}

const home = { name: SITE.name, path: "/" };
const pages = [];

// Feature index
pages.push({
  path: "/features/",
  page: {
    name: "Features",
    title: `Features: tasks, notebook, calendar and team hub | ${SITE.name}`,
    summary:
      "Every BetterEveryDay feature: Congruence, Task List, Calendar, Notebook, Nodes, Journeys, Community, open groups and the Business hub.",
    intro: SITE.description,
    sections: [
      { heading: "Personal", items: PERSONAL.map((p) => ({ name: p.name, path: featurePath(p), summary: p.summary })) },
      {
        heading: "Business",
        items: [BUSINESS_OVERVIEW, ...BUSINESS].map((p) => ({ name: p.name, path: businessPath(p), summary: p.summary })),
      },
    ],
    connects: TOGETHER,
    appRoute: "dashboard",
  },
  crumbs: [home, { name: "Features", path: "/features/" }],
});

for (const p of PERSONAL) {
  pages.push({
    path: featurePath(p),
    page: p,
    crumbs: [home, { name: "Features", path: "/features/" }, { name: p.name, path: featurePath(p) }],
  });
}

pages.push({
  path: "/business/",
  page: BUSINESS_OVERVIEW,
  crumbs: [home, { name: "Business", path: "/business/" }],
});
for (const p of BUSINESS) {
  pages.push({
    path: businessPath(p),
    page: p,
    crumbs: [home, { name: "Business", path: "/business/" }, { name: p.name, path: businessPath(p) }],
  });
}

for (const entry of pages) {
  write(`${entry.path.slice(1)}index.html`, page(entry));
}

// Sitemap (the app's own #/ routes are not separate pages to a crawler).
const addresses = ["/", ...pages.map((p) => p.path), "/privacy/"];
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map((a) => `  <url><loc>${url(a)}</loc></url>`).join("\n")}
</urlset>
`,
);

// llms.txt (https://llmstxt.org): a plain summary for AI agents.
const line = (path, p) => `- [${p.name}](${url(path)}): ${p.summary}`;
write(
  "llms.txt",
  `# ${SITE.name}

> ${SITE.description}

${TOGETHER}

${SITE.name} (bettereveryday.study) is a web app by ${SITE.author}. It is free during beta and open source under the AGPL-3.0 license (${SITE.github}). It is not affiliated with other products or brands that use the words "Better Every Day".

- Open the app: ${SITE.origin}/#/dashboard
- All features: ${url("/features/")}

## Personal features

${PERSONAL.map((p) => line(featurePath(p), p)).join("\n")}

## Business features

${line("/business/", BUSINESS_OVERVIEW)}
${BUSINESS.map((p) => line(businessPath(p), p)).join("\n")}

## Optional

- [Source code](${SITE.github}): React, TypeScript, Vite and Firebase.
`,
);

console.log(`SEO: wrote ${pages.length} pages, sitemap.xml (${addresses.length} addresses) and llms.txt`);
