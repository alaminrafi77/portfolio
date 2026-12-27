import { Marked } from 'marked';

export interface Article {
  slug: string;
  title: string;
  category: string;
  summary: string;
  tags: string[];
  cover?: string;
  body: string;
  published: string;
  updated: string;
}

export interface ArticleStore {
  articles: Article[];
  // Slugs of deleted or renamed posts: the build replaces their old page.
  removed: string[];
}

export interface UploadFile {
  path: string;
  base64: string;
}

export const CATEGORIES = ['Article', 'Tutorial', 'Research Note', 'Project', 'News', 'Photo / Video', 'Personal'];

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const safeUrl = (u: string) => (/^(https?:|mailto:|\/|#)/i.test(u.trim()) ? u.trim() : '#');

const YOUTUBE = /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:\S*&)?v=|shorts\/)|youtu\.be\/)([\w-]{11})\S*$/;

const md = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html({ text }) {
      return esc(text);
    },
    link({ href, tokens }) {
      const url = safeUrl(href);
      const external = /^https?:/i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${esc(url)}"${external}>${this.parser.parseInline(tokens)}</a>`;
    },
    image({ href, text }) {
      return `<img src="${esc(safeUrl(href))}" alt="${esc(text)}" loading="lazy">`;
    },
    paragraph({ text }) {
      const video = text.trim().match(YOUTUBE);
      return video
        ? `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${video[1]}" title="YouTube video" allowfullscreen loading="lazy"></iframe></div>`
        : false;
    },
  },
});

export const renderMarkdown = (body: string) => md.parse(body, { async: false }) as string;

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kuala_Lumpur',
  });

export const slugify = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 70)
    .replace(/^-+|-+$/g, '');

export const ARTICLE_CSS = `
.article-body{font-size:16px;line-height:1.7;color:#111;overflow-wrap:anywhere}
.article-body p,.article-body ul,.article-body ol,.article-body pre,.article-body table,.article-body blockquote{margin:0 0 1em}
.article-body h1,.article-body h2,.article-body h3{font-family:Georgia,serif;font-weight:700;color:#000080;line-height:1.3;margin:1.4em 0 .5em}
.article-body h1{font-size:1.5em}.article-body h2{font-size:1.35em}.article-body h3{font-size:1.15em}
.article-body ul{list-style:disc;padding-left:1.5em}.article-body ol{list-style:decimal;padding-left:1.5em}
.article-body a{color:#0000ee;text-decoration:underline}
.article-body img{max-width:100%;height:auto;border:2px solid #808080}
.article-body blockquote{border-left:4px solid #000080;padding-left:1em;color:#444}
.article-body code{background:#eee;padding:1px 4px;font-family:monospace;font-size:.9em}
.article-body pre{background:#000;color:#0f0;padding:12px;overflow-x:auto}.article-body pre code{background:none;padding:0}
.article-body table{border-collapse:collapse;display:block;overflow-x:auto}.article-body th,.article-body td{border:1px solid #808080;padding:4px 8px}
.article-body .video{position:relative;padding-top:56.25%;margin:0 0 1em}.article-body .video iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
`;

// ---- Publishing: each post is one commit to the site's own repository ----

const API = 'https://api.github.com/repos/alaminrafi77/portfolio';
const STORE_PATH = 'public/articles/articles.json';
const KEY_NAME = 'alamin_publish_key';

export const publishKey = {
  get: (): string => {
    try {
      return localStorage.getItem(KEY_NAME) ?? '';
    } catch {
      return '';
    }
  },
  set: (key: string) => localStorage.setItem(KEY_NAME, key),
  clear: () => {
    try {
      localStorage.removeItem(KEY_NAME);
    } catch {
      // ignore
    }
  },
};

async function github(key: string, path: string, body?: unknown, method = body ? 'POST' : 'GET') {
  const res = await fetch(API + path, {
    method,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: path.startsWith('/contents/') ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.ok) return res.json();
  if (res.status === 401) throw new Error('The publishing key is wrong or has expired. Create a new one.');
  if (res.status === 403 || res.status === 404) {
    throw new Error('This key cannot write to the portfolio repository. It needs "Contents: Read and write".');
  }
  throw new Error(`GitHub returned an error (${res.status}). Please try again.`);
}

// Creating an unattached blob proves the key can write, without changing the site.
export const checkKey = (key: string) => github(key, '/git/blobs', { content: 'key check', encoding: 'utf-8' });

export async function publish(
  key: string,
  change: (store: ArticleStore) => ArticleStore,
  files: UploadFile[],
  message: string,
): Promise<ArticleStore> {
  const head = (await github(key, '/git/ref/heads/main')).object.sha;
  const base = (await github(key, `/git/commits/${head}`)).tree.sha;
  const store = change(await github(key, `/contents/${STORE_PATH}?ref=${head}`));

  const tree: unknown[] = [
    { path: STORE_PATH, mode: '100644', type: 'blob', content: JSON.stringify(store, null, 2) + '\n' },
  ];
  for (const file of files) {
    const blob = await github(key, '/git/blobs', { content: file.base64, encoding: 'base64' });
    tree.push({ path: `public${file.path}`, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const newTree = await github(key, '/git/trees', { base_tree: base, tree });
  const commit = await github(key, '/git/commits', { message, tree: newTree.sha, parents: [head] });
  await github(key, '/git/refs/heads/main', { sha: commit.sha }, 'PATCH');
  return store;
}
