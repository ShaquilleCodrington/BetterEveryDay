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
//   public/about/index.html               who builds it (2026-12-14)
//   public/llms-full.txt                  every page as plain text (2026-12-14)
//   public/404.html                       real "not found" page (2026-12-14)
//   index.html  (between the seo:home markers)  home page words that
//               crawlers read before the app's JavaScript loads (2026-12-14)
//
// Run:  npm run seo   (also runs before every `npm run build`)
// The output is committed, so Cloudflare Pages needs no
// extra step. Plain HTML, no JavaScript: search engines and
// AI agents read it as-is.
// ======================================================

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE, TOGETHER, PERSONAL, BUSINESS, BUSINESS_OVERVIEW, FAQ, ABOUT } from "./seo/pages.mjs";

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

// 2026-12-14: who makes the app, shared by every page's structured data.
const PERSON = { "@type": "Person", name: SITE.author, url: SITE.founderProfile };
const ORG = {
  "@type": "Organization",
  "@id": `${SITE.origin}/#organization`,
  name: SITE.name,
  alternateName: "Better Every Day",
  url: `${SITE.origin}/`,
  logo: `${SITE.origin}/BetterEveryDayLogo.png`,
  founder: PERSON,
  sameAs: SITE.sameAs,
};
const faqLd = (faq) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
});
const faqHtml = (faq) => `<section class="seo-block">
        <h2>Questions people ask</h2>
        ${faq.map((f) => `<h3>${esc(f.q)}</h3>\n        <p>${esc(f.a)}</p>`).join("\n        ")}
      </section>`;

function nav(current) {
  const link = (href, label) =>
    href === current ? `<span aria-current="page">${esc(label)}</span>` : `<a href="${href}">${esc(label)}</a>`;
  return `<nav class="seo-nav" aria-label="Features">
      <p><strong>Personal</strong> ${PERSONAL.map((p) => link(featurePath(p), p.name)).join(" ")}</p>
      <p><strong>Business</strong> ${link("/business/", "Overview")} ${BUSINESS.map((p) => link(businessPath(p), p.name)).join(" ")}</p>
      <p><strong>More</strong> ${link("/features/", "All features")} ${link("/about/", "About")} ${link("/privacy/", "Privacy")} ${link("/llms.txt", "For AI agents")}</p>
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
      dateModified: SITE.updated,
      inLanguage: "en",
      primaryImageOfPage: SITE.image,
      isPartOf: { "@type": "WebSite", name: SITE.name, url: `${SITE.origin}/` },
      publisher: ORG,
      about: {
        "@type": "SoftwareApplication",
        name: SITE.name,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        url: `${SITE.origin}/`,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        featureList: p.name,
        author: PERSON,
        license: "https://www.gnu.org/licenses/agpl-3.0.html",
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
  if (p.faq) jsonLd.push(faqLd(p.faq));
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
    <meta property="og:image" content="${SITE.image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="BetterEveryDay: personal and business productivity ecosystem" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
    <link rel="stylesheet" href="/seo.css" />
    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  </head>
  <body>
    <!-- 2026-12-12: same modules as the website: panel bar, dark hero, brown
         features section with beige/brown blocks, charcoal footer. -->
    <div class="seo-shell">
    <header class="seo-header">
      <a class="seo-brand" href="/"><img src="/logo-wordmark-black.png" alt="${SITE.name}" width="160" height="32" /></a>
      <a class="seo-cta" href="${appLink}"><span class="seo-cta-long">${esc(p.name === "Features" || p.slug === "about" ? "Open the app" : /^open /i.test(p.name) ? `Go to ${p.name} in the app` : `Open ${p.name} in the app`)}</span><span class="seo-cta-short">Open app</span></a>
    </header>
    <section class="seo-hero">
      <p class="seo-crumbs">${crumbs.map((c) => `<a href="${c.path}">${esc(c.name)}</a>`).join(" / ")}</p>
      <h1>${esc(p.name)}</h1>
      <p class="seo-lede">${esc(p.intro)}</p>
      <a class="seo-hero-button" href="${appLink}">${esc(p.name === "Features" || p.slug === "about" ? "Try BetterEveryDay free" : `Try ${p.name} free`)}</a>
    </section>
    <main class="seo-features">
      ${p.sections.map(sectionHtml).join("\n      ")}
      <section class="seo-block">
        <h2>${esc(p.connectsHeading || "How it fits with the rest of BetterEveryDay")}</h2>
        <p>${esc(p.connects)}</p>
      </section>
      ${p.faq ? faqHtml(p.faq) : ""}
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
    title: `Features: notes, tasks, calendar and Business Hub | ${SITE.name}`,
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
    faq: FAQ,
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

// 2026-12-14: About page.
pages.push({
  path: "/about/",
  page: ABOUT,
  crumbs: [home, { name: "About", path: "/about/" }],
});

for (const entry of pages) {
  write(`${entry.path.slice(1)}index.html`, page(entry));
}

// Sitemap (the app's own #/ routes are not separate pages to a crawler).
const addresses = ["/", ...pages.map((p) => p.path), "/privacy/"];
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map((a) => `  <url><loc>${url(a)}</loc><lastmod>${SITE.updated}</lastmod></url>`).join("\n")}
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
- About: ${url("/about/")}
- Every page as plain text: ${url("/llms-full.txt")}

## Personal features

${PERSONAL.map((p) => line(featurePath(p), p)).join("\n")}

## Business features

${line("/business/", BUSINESS_OVERVIEW)}
${BUSINESS.map((p) => line(businessPath(p), p)).join("\n")}

## Questions people ask

${FAQ.map((f) => `- ${f.q} ${f.a}`).join("\n")}

## Optional

- [About](${url("/about/")}): ${ABOUT.summary}
- [Privacy policy](${url("/privacy/")})
- [Source code](${SITE.github}): React, TypeScript, Vite and Firebase.
`,
);

// 2026-12-14: llms-full.txt, every public page as plain text in one file,
// so an AI agent can read the whole site in a single request.
const pageText = ({ path, page: p }) => {
  const out = [`## ${p.name}`, "", `Address: ${url(path)}`, "", p.intro, ""];
  for (const sec of p.sections) {
    out.push(`### ${sec.heading}`, "");
    for (const t of sec.paragraphs || []) out.push(t, "");
    if (sec.steps) out.push(...sec.steps.map((t, i) => `${i + 1}. ${t}`), "");
    if (sec.items) out.push(...sec.items.map((i) => `- ${i.name} (${url(i.path)}): ${i.summary}`), "");
  }
  out.push(`### ${p.connectsHeading || "How it fits with the rest of BetterEveryDay"}`, "", p.connects, "");
  return out.join("\n");
};
write(
  "llms-full.txt",
  `# ${SITE.name}: full text

> ${SITE.description}

${TOGETHER}

${SITE.name} (bettereveryday.study) is a web app by ${SITE.author}. It is free during beta and open source under the AGPL-3.0 license (${SITE.github}). It is not affiliated with other products or brands that use the words "Better Every Day".

Open the app: ${SITE.origin}/#/dashboard

${pages.map(pageText).join("\n")}
## Questions people ask

${FAQ.map((f) => `### ${f.q}\n\n${f.a}\n`).join("\n")}`,
);

// 2026-12-14: a real "not found" page. Without it Cloudflare Pages answers
// every unknown address with the app's home page and a 200, which search
// engines count as duplicate ("soft 404") pages.
write(
  "404.html",
  `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Page not found | ${SITE.name}</title>
    <meta name="robots" content="noindex" />
    <link rel="icon" type="image/x-icon" href="/favicon.ico" />
    <link rel="stylesheet" href="/seo.css" />
  </head>
  <body>
    <div class="seo-shell">
    <header class="seo-header">
      <a class="seo-brand" href="/"><img src="/logo-wordmark-black.png" alt="${SITE.name}" width="160" height="32" /></a>
      <a class="seo-cta" href="${SITE.origin}/#/dashboard"><span class="seo-cta-long">Open the app</span><span class="seo-cta-short">Open app</span></a>
    </header>
    <section class="seo-hero">
      <h1>Page not found</h1>
      <p class="seo-lede">There's nothing at this address. App pages start with /#/, for example ${SITE.origin}/#/dashboard.</p>
      <a class="seo-hero-button" href="/">Go to the home page</a>
    </section>
    <footer class="seo-footer">
      <img class="seo-footer-logo" src="/logo-wordmark-white.png" alt="${SITE.name}" width="200" height="40" />
      ${nav("")}
    </footer>
    </div>
  </body>
</html>
`,
);

// 2026-12-14: home page words for crawlers and AI agents. The website at "/"
// is drawn by JavaScript, so most AI agents saw an empty page. This block sits
// inside #root in index.html; React replaces it as soon as the app starts, and
// a small script hides it on app pages (/#/...). Same words as the website.
const homeBlock = `<div id="seo-home" class="seo-home">
        <h1>${SITE.name}</h1>
        <p>${esc(SITE.tagline)} ${esc(SITE.description)}</p>
        <p>${esc(TOGETHER)}</p>
        <p><a href="${SITE.origin}/#/dashboard">Open the app and try it free</a></p>
        <h2>Personal features</h2>
        <ul>${PERSONAL.map((p) => `<li><a href="${featurePath(p)}">${esc(p.name)}</a>: ${esc(p.summary)}</li>`).join("")}</ul>
        <h2>Business features</h2>
        <ul>${[BUSINESS_OVERVIEW, ...BUSINESS].map((p) => `<li><a href="${businessPath(p)}">${esc(p.name)}</a>: ${esc(p.summary)}</li>`).join("")}</ul>
        <h2>Questions people ask</h2>
        ${FAQ.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
        <p><a href="/features/">All features</a> · <a href="/about/">About</a> · <a href="/privacy/">Privacy</a> · <a href="/llms.txt">For AI agents</a> · <a href="${SITE.github}">Code on GitHub</a></p>
      </div>`;
const indexFile = join(root, "index.html");
const indexHtml = readFileSync(indexFile, "utf8");
const marker = /(<!-- seo:home:start -->)[\s\S]*?(<!-- seo:home:end -->)/;
if (!marker.test(indexHtml)) throw new Error("index.html is missing the seo:home markers inside #root");
const nextIndex = indexHtml.replace(marker, (_, a, b) => `${a}\n      ${homeBlock}\n      ${b}`);
if (nextIndex !== indexHtml) writeFileSync(indexFile, nextIndex);

// 2026-12-14: home page FAQ markup, also between markers in index.html.
const faqMarker = /(<!-- seo:faq:start -->)[\s\S]*?(<!-- seo:faq:end -->)/;
const withFaq = readFileSync(indexFile, "utf8");
if (!faqMarker.test(withFaq)) throw new Error("index.html is missing the seo:faq markers");
const nextFaq = withFaq.replace(
  faqMarker,
  (_, a, b) => `${a}\n    <script type="application/ld+json">${JSON.stringify(faqLd(FAQ))}</script>\n    ${b}`,
);
if (nextFaq !== withFaq) writeFileSync(indexFile, nextFaq);

console.log(
  `SEO: wrote ${pages.length} pages, sitemap.xml (${addresses.length} addresses), llms.txt, llms-full.txt, 404.html and the home block in index.html`,
);
