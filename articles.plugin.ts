import fs from 'fs';
import path from 'path';
import type { Plugin } from 'vite';
import { ARTICLE_CSS, Article, ArticleStore, esc, formatDate, renderMarkdown } from './src/utils/articles';

const SITE = 'https://arafi.tech';
const PERSON = 'Md Al Amin Rafi';

const page = (title: string, head: string, body: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
${head}
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png">
<style>
body{margin:0;background:#008080;font-family:sans-serif;color:#000}
.win{max-width:800px;margin:24px auto;background:#fff;border:3px outset #dfdfdf}
.bar{background:#000080;color:#fff;font:bold 13px monospace;padding:6px 10px}
.bar a{color:#fff}.in{padding:20px}h1{font-family:Georgia,serif;color:#000080;line-height:1.25;margin:0 0 8px}
.meta{font:12px monospace;color:#555;margin:0 0 20px}.cover{width:100%;height:auto;margin-bottom:20px}
${ARTICLE_CSS}
</style>
</head>
<body><div class="win"><div class="bar"><a href="/">${PERSON}</a> &gt; <a href="/#articles">Articles</a></div><main class="in">
${body}
</main></div></body>
</html>
`;

function articlePage(a: Article) {
  const url = `${SITE}/articles/${a.slug}/`;
  const image = SITE + (a.cover || '/md_al_amin_rafi.jpg');
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: a.title,
    description: a.summary,
    image,
    datePublished: a.published,
    dateModified: a.updated,
    keywords: a.tags.join(', '),
    mainEntityOfPage: url,
    author: { '@type': 'Person', name: PERSON, alternateName: 'Alamin Rafi', url: `${SITE}/` },
  }).replace(/</g, '\\u003c');
  const head = `<meta name="description" content="${esc(a.summary)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(a.title)}">
<meta property="og:description" content="${esc(a.summary)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${ld}</script>`;
  const cover = a.cover ? `<img class="cover" src="${esc(a.cover)}" alt="">` : '';
  return page(
    `${a.title} | Alamin Rafi`,
    head,
    `<article><h1>${esc(a.title)}</h1>
<p class="meta">${esc(a.category)} | ${formatDate(a.published)} | By ${PERSON} (Alamin Rafi)</p>
${cover}<div class="article-body">${renderMarkdown(a.body)}</div></article>`,
  );
}

// Gives every post its own page, so it can be shared and found on Google.
export function articlesPlugin(): Plugin {
  let out = '';
  return {
    name: 'articles',
    apply: 'build',
    configResolved(config) {
      out = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const store: ArticleStore = JSON.parse(fs.readFileSync(path.join(out, 'articles/articles.json'), 'utf8'));
      const write = (dir: string, html: string) => {
        fs.mkdirSync(path.join(out, dir), { recursive: true });
        fs.writeFileSync(path.join(out, dir, 'index.html'), html);
      };
      for (const a of store.articles) write(`articles/${a.slug}`, articlePage(a));
      for (const slug of store.removed) {
        write(
          `articles/${slug}`,
          page('Post removed', '<meta name="robots" content="noindex">', '<h1>This post is no longer available</h1><p><a href="/#articles">See all articles</a></p>'),
        );
      }
      write(
        'articles',
        page(
          'Articles | Alamin Rafi (Md Al Amin Rafi)',
          `<meta name="description" content="Articles, tutorials and updates by Alamin Rafi (Md Al Amin Rafi), AI engineer and researcher."><link rel="canonical" href="${SITE}/articles/">`,
          `<h1>Articles</h1>${
            store.articles
              .map((a) => `<h2><a href="/articles/${a.slug}/">${esc(a.title)}</a></h2><p class="meta">${esc(a.category)} | ${formatDate(a.published)}</p><p>${esc(a.summary)}</p>`)
              .join('\n') || '<p>No articles yet.</p>'
          }`,
        ),
      );
      const urls = store.articles.map(
        (a) => `  <url>\n    <loc>${SITE}/articles/${a.slug}/</loc>\n    <lastmod>${a.updated.slice(0, 10)}</lastmod>\n  </url>\n`,
      );
      if (urls.length) urls.unshift(`  <url>\n    <loc>${SITE}/articles/</loc>\n  </url>\n`);
      const map = path.join(out, 'sitemap.xml');
      fs.writeFileSync(map, fs.readFileSync(map, 'utf8').replace('</urlset>', urls.join('') + '</urlset>'));
    },
  };
}
