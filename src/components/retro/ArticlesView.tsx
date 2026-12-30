import React, { useEffect, useState } from 'react';
import {
  Article, ArticleStore, ARTICLE_CSS, CATEGORIES, UploadFile,
  checkKey, formatDate, publish, publishKey, renderMarkdown, slugify,
} from '../../utils/articles';
import { playRetroClick } from '../../utils/audio';

const DRAFT = 'alamin_article_draft';
const NEW_KEY_URL = 'https://github.com/settings/personal-access-tokens/new?name=arafi-articles&target_name=alaminrafi77&expires_in=90&contents=write';
const BTN = 'px-3 py-1.5 bevel-button font-bold text-xs disabled:opacity-50';
const FIELD = 'w-full bevel-field p-2 text-sm text-black';

type Draft = Omit<Article, 'tags' | 'published' | 'updated'> & { tags: string; attachments: string[]; original?: string; published?: string };
type Previews = Record<string, string>;

const emptyDraft: Draft = { slug: '', title: '', category: CATEGORIES[0], summary: '', tags: '', cover: '', body: '', attachments: [] };

// Photos and PDFs sit at the end of a post as Markdown lines; the form shows them as thumbnails.
const ATTACHMENT = /^!?\[[^\]]*\]\(\/articles\/files\/[\w.-]+\)$/;
const splitBody = (text: string) => {
  const lines = text.split('\n');
  const attachments: string[] = [];
  while (lines.length && (!lines[lines.length - 1].trim() || ATTACHMENT.test(lines[lines.length - 1].trim()))) {
    const line = lines.pop()!.trim();
    if (line) attachments.unshift(line);
  }
  return { body: lines.join('\n'), attachments };
};
const fileOf = (attachment: string) => attachment.slice(attachment.lastIndexOf('](') + 2, -1);
const firstImage = (a: Article) => a.cover || a.body.match(/!\[[^\]]*\]\((\/articles\/files\/[\w.-]+)\)/)?.[1];

const readDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(blob);
  });

// Photos are shrunk to 1600px before upload so pages stay fast.
async function prepareFile(file: File): Promise<UploadFile & { preview: string; isImage: boolean }> {
  let blob: Blob = file;
  let ext = (file.name.split('.').pop() || '').toLowerCase();
  const isImage = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);
  if (!isImage && ext !== 'pdf') throw new Error('Use a JPG, PNG, WebP, GIF or PDF file.');
  if (isImage && ext !== 'gif') {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    blob = await new Promise<Blob>((ok, fail) =>
      canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not read that picture.'))), 'image/jpeg', 0.85));
    ext = 'jpg';
  }
  if (blob.size > 15e6) throw new Error('That file is over 15 MB. Please use a smaller one.');
  const preview = await readDataUrl(blob);
  const name = `${Date.now()}-${slugify(file.name.replace(/\.[^.]+$/, '')) || 'file'}.${ext}`;
  return { path: `/articles/files/${name}`, base64: preview.split(',')[1], preview, isImage };
}

const Body: React.FC<{ body: string; previews: Previews }> = ({ body, previews }) => {
  let html = renderMarkdown(body);
  for (const [path, url] of Object.entries(previews)) html = html.replaceAll(`"${path}"`, `"${url}"`);
  return <div className="article-body" dangerouslySetInnerHTML={{ __html: html }} />;
};

interface Props {
  isAdmin: boolean;
  soundEnabled: boolean;
  onLogin: () => void;
}

export const ArticlesView: React.FC<Props> = ({ isAdmin, soundEnabled, onLogin }) => {
  const [store, setStore] = useState<ArticleStore | null>(null);
  const [failed, setFailed] = useState(false);
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [filter, setFilter] = useState('All');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [previews, setPreviews] = useState<Previews>({});
  const [showPreview, setShowPreview] = useState(false);
  const [key, setKey] = useState(publishKey.get);
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => {
    fetch('/articles/articles.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setStore)
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setDraft(null);
      setKey('');
    }
  }, [isAdmin]);

  const edit = (next: Draft) => {
    setDraft(next);
    try {
      if (!next.original) localStorage.setItem(DRAFT, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const run = async (task: () => Promise<void>) => {
    playRetroClick(soundEnabled);
    setBusy(true);
    setNotice(null);
    try {
      await task();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Something went wrong. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const startNew = () => {
    playRetroClick(soundEnabled);
    setNotice(null);
    setFiles([]);
    let saved = emptyDraft;
    try {
      saved = { ...emptyDraft, ...JSON.parse(localStorage.getItem(DRAFT) || '{}'), cover: '', attachments: [] };
    } catch {
      // ignore
    }
    setDraft(saved);
  };

  const startEdit = (a: Article) => {
    playRetroClick(soundEnabled);
    setNotice(null);
    setFiles([]);
    setDraft({ ...a, ...splitBody(a.body), tags: a.tags.join(', '), original: a.slug });
  };

  const saveKey = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const value = keyInput.trim();
      await checkKey(value);
      publishKey.set(value);
      setKey(value);
      setKeyInput('');
      setNotice({ ok: true, text: 'Connected. You can post now.' });
    });
  };

  const addFile = (e: React.ChangeEvent<HTMLInputElement>, asCover: boolean) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!picked.length) return;
    run(async () => {
      for (const file of picked) {
        const f = await prepareFile(file);
        if (asCover && !f.isImage) throw new Error('The cover must be a picture.');
        const label = f.isImage ? '' : file.name.replace(/[[\]]/g, '');
        setFiles((all) => [...all, { path: f.path, base64: f.base64 }]);
        setPreviews((all) => ({ ...all, [f.path]: f.preview }));
        setDraft((d) => {
          if (!d) return d;
          if (asCover) return { ...d, cover: f.path };
          return { ...d, attachments: [...d.attachments, `${f.isImage ? '!' : ''}[${label}](${f.path})`] };
        });
      }
    });
  };

  const submit = () =>
    run(async () => {
      if (!draft) return;
      const now = new Date().toISOString();
      let text = draft.body.trim();
      if (!text && !draft.title.trim() && !draft.attachments.length) throw new Error('Write something or add a photo first.');
      let title = draft.title.trim();
      if (!title) {
        // No title given: a short first line becomes the title, a long one is shortened.
        const [first, ...rest] = text.split('\n');
        const clean = first.replace(/[#*_>`~]/g, '').trim();
        if (!clean || /^https?:/i.test(clean)) title = `Post, ${formatDate(now)}`;
        else if (clean.length <= 80) {
          title = clean;
          text = rest.join('\n').trim();
        } else title = `${clean.slice(0, 77)}...`;
      }
      const body = [text, ...draft.attachments].filter(Boolean).join('\n\n');
      let slug = slugify(draft.slug || title) || `post-${now.slice(0, 16).replace(/\D/g, '')}`;
      if (!draft.slug && store?.articles.some((x) => x.slug === slug)) slug += `-${now.slice(0, 19).replace(/\D/g, '')}`;
      if (slug === 'files') throw new Error('Please choose a different link name.');
      const plain = text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*_>`~]/g, '').replace(/\s+/g, ' ').trim();
      const article: Article = {
        slug,
        title,
        category: draft.category,
        summary: draft.summary.trim() || (plain.length > 155 ? `${plain.slice(0, 152)}...` : plain || title),
        tags: draft.tags.split(',').map((t) => t.trim()).filter(Boolean),
        cover: draft.cover || undefined,
        body,
        published: draft.published || now,
        updated: now,
      };
      const used = files.filter((f) => f.path === article.cover || article.body.includes(f.path));
      const missing = `${article.cover ?? ''} ${article.body}`.match(/\/articles\/files\/[\w.-]+/g) ?? [];
      const known = JSON.stringify(store?.articles ?? []);
      if (missing.some((p) => !used.some((f) => f.path === p) && !known.includes(p))) {
        throw new Error('A picture or file from an earlier draft was not kept. Please remove it and add it again.');
      }
      const next = await publish(
        key,
        (s) => {
          if (slug !== draft.original && s.articles.some((a) => a.slug === slug)) {
            throw new Error('Another post already uses this link name. Please change it.');
          }
          return {
            articles: [article, ...s.articles.filter((a) => a.slug !== draft.original)].sort((a, b) =>
              b.published.localeCompare(a.published)),
            removed: [...s.removed, ...(draft.original && draft.original !== slug ? [draft.original] : [])].filter(
              (r, i, all) => r !== slug && all.indexOf(r) === i),
          };
        },
        used,
        `${draft.original ? 'Update' : 'Add'} article: ${title}`,
      );
      if (!draft.original) localStorage.removeItem(DRAFT);
      setStore(next);
      setDraft(null);
      setFiles([]);
      setOpenSlug(slug);
      setNotice({ ok: true, text: 'Posted! Visitors will see it in about 1 to 3 minutes.' });
    });

  const remove = (a: Article) =>
    run(async () => {
      const next = await publish(
        key,
        (s) => ({
          articles: s.articles.filter((x) => x.slug !== a.slug),
          removed: [...s.removed.filter((r) => r !== a.slug), a.slug],
        }),
        [],
        `Remove article: ${a.title}`,
      );
      setStore(next);
      setOpenSlug(null);
      setConfirmDelete(null);
      setNotice({ ok: true, text: 'Deleted. It will disappear from the site in about 1 to 3 minutes.' });
    });

  const articles = store?.articles ?? [];
  const open = articles.find((a) => a.slug === openSlug);
  const src = (path?: string) => (path ? previews[path] ?? path : undefined);
  const shown = articles.filter((a) => filter === 'All' || a.category === filter);
  const canPost = isAdmin && !!key;

  return (
    <div className="space-y-4">
      <style>{ARTICLE_CSS}</style>
      <div className="border-b-2 border-black pb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold font-serif text-[#000080]">ARTICLES</h2>
          <p className="text-xs text-gray-600 font-mono">Articles, tutorials, project notes and updates.</p>
        </div>
        {!isAdmin && <button className={BTN} onClick={onLogin}>🔑 Log in to post</button>}
      </div>

      {notice && (
        <p role="status" className={`p-2 border text-sm font-bold ${notice.ok ? 'bg-green-100 border-green-700 text-green-900' : 'bg-red-100 border-red-700 text-red-900'}`}>
          {notice.text}
        </p>
      )}

      {isAdmin && !key && (
        <form onSubmit={saveKey} className="bg-[#c0c0c0] bevel-outset p-4 space-y-3 text-sm">
          <h3 className="font-bold">🔐 Connect your publishing key (one time)</h3>
          <ol className="list-decimal pl-5 space-y-1">
            <li>
              Sign in to GitHub as <b>alaminrafi77</b> and open{' '}
              <a className="text-[#0000ee] underline" href={NEW_KEY_URL} target="_blank" rel="noreferrer">New fine-grained token</a>.
            </li>
            <li>Repository access: <b>Only select repositories</b>, then choose <b>portfolio</b>.</li>
            <li>Permissions: add <b>Contents</b> and set it to <b>Read and write</b>.</li>
            <li>Generate the token, copy it and paste it here.</li>
          </ol>
          <input type="text" name="username" autoComplete="username" value="arafi.tech publishing key" readOnly hidden />
          <input className={FIELD} type="password" autoComplete="current-password" aria-label="Publishing key" placeholder="github_pat_..."
            value={keyInput} onChange={(e) => setKeyInput(e.target.value)} />
          <p className="text-xs">The key stays in this browser only. Logging off removes it. Never share it with anyone.</p>
          <button className={BTN} disabled={busy || !keyInput.trim()}>{busy ? 'Checking...' : 'Connect'}</button>
        </form>
      )}

      {draft && canPost && (
        <div className="bg-[#c0c0c0] bevel-outset p-4 space-y-3 text-sm">
          <h3 className="font-bold">{draft.original ? 'Edit post' : 'Create post'}</h3>
          {showPreview ? (
            <div className="bg-white p-4 bevel-inset min-h-40"><Body body={[draft.body, ...draft.attachments].join('\n\n')} previews={previews} /></div>
          ) : (
            <textarea className={`${FIELD} min-h-40 !text-base`} aria-label="Post text" placeholder="What do you want to share?" autoFocus
              value={draft.body} onChange={(e) => edit({ ...draft, body: e.target.value })} />
          )}
          {draft.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {draft.attachments.map((a) => (
                <div key={a} className="relative bg-white border-2 border-gray-600">
                  {a.startsWith('!')
                    ? <img src={src(fileOf(a))} alt="Attached photo" className="h-28 w-28 object-cover" />
                    : <span className="flex h-28 w-28 items-center p-2 text-xs break-all">📄 {a.slice(1, a.lastIndexOf(']('))}</span>}
                  <button aria-label="Remove file" className="absolute top-0 right-0 w-6 h-6 bevel-button font-bold"
                    onClick={() => edit({ ...draft, attachments: draft.attachments.filter((x) => x !== a) })}>✕</button>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className={`${BTN} !text-sm`}>📷 Photo / PDF
              <input type="file" multiple className="sr-only" accept="image/*,.pdf" onChange={(e) => addFile(e, false)} />
            </label>
            <div className="flex gap-2">
              <button className={BTN} disabled={busy} onClick={() => setDraft(null)}>Close</button>
              <button className={`${BTN} !text-sm !px-6 text-[#006000]`} disabled={busy} onClick={submit}>{busy ? 'Please wait...' : draft.original ? 'Save' : 'Post'}</button>
            </div>
          </div>
          <details className="border-t border-gray-500 pt-2">
            <summary className="cursor-pointer">More options (title, type, cover, preview)</summary>
            <div className="space-y-3 pt-3">
              <label className="block font-bold">Title (optional, otherwise your first line is used)
                <input className={FIELD} value={draft.title} onChange={(e) => edit({ ...draft, title: e.target.value })} />
              </label>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block font-bold">Type
                  <select className={FIELD} value={draft.category} onChange={(e) => edit({ ...draft, category: e.target.value })}>
                    {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className="block font-bold">Tags (separate with commas)
                  <input className={FIELD} value={draft.tags} onChange={(e) => edit({ ...draft, tags: e.target.value })} />
                </label>
              </div>
              <label className="block font-bold">Short summary (shown on Google and in the list)
                <input className={FIELD} maxLength={200} value={draft.summary} onChange={(e) => edit({ ...draft, summary: e.target.value })} />
              </label>
              <label className="block font-bold">Link name (English letters)
                <input className={FIELD} placeholder={slugify(draft.title) || 'my-post'} value={draft.slug} onChange={(e) => edit({ ...draft, slug: e.target.value })} />
              </label>
              <div className="flex flex-wrap gap-2 items-center">
                <label className={BTN}>🖼️ {draft.cover ? 'Change cover' : 'Cover picture'}
                  <input type="file" className="sr-only" accept="image/*" onChange={(e) => addFile(e, true)} />
                </label>
                {draft.cover && <button className={BTN} onClick={() => edit({ ...draft, cover: '' })}>Remove cover</button>}
                <button className={BTN} onClick={() => setShowPreview(!showPreview)}>{showPreview ? '✏️ Write' : '👁️ Preview'}</button>
              </div>
              {draft.cover && <img src={src(draft.cover)} alt="Cover" className="max-h-40 border-2 border-gray-600" />}
              <p className="text-xs">In the text: ## Heading, **bold**, - list. A YouTube link on its own line shows the video.</p>
            </div>
          </details>
        </div>
      )}

      {!draft && open && (
        <article className="border-2 border-gray-400 p-4 sm:p-6 bg-white">
          <button className={BTN} onClick={() => { setOpenSlug(null); setConfirmDelete(null); }}>← All articles</button>
          <h3 className="text-2xl font-bold font-serif text-[#000080] mt-4">{open.title}</h3>
          <p className="text-xs font-mono text-gray-600 my-2">
            {open.category} · {formatDate(open.published)} · <a className="text-[#0000ee] underline" href={`/articles/${open.slug}/`}>Link to share</a>
          </p>
          {open.cover && <img src={src(open.cover)} alt="" className="w-full h-auto mb-4 border-2 border-gray-400" />}
          <Body body={open.body} previews={previews} />
          {open.tags.length > 0 && <p className="text-xs font-mono text-gray-600">{open.tags.map((t) => `#${t}`).join('  ')}</p>}
          {canPost && (
            <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-gray-300">
              <button className={BTN} disabled={busy} onClick={() => startEdit(open)}>✏️ Edit</button>
              {confirmDelete === open.slug ? (
                <>
                  <button className={`${BTN} text-red-700`} disabled={busy} onClick={() => remove(open)}>{busy ? 'Deleting...' : 'Yes, delete this post'}</button>
                  <button className={BTN} disabled={busy} onClick={() => setConfirmDelete(null)}>Keep it</button>
                </>
              ) : (
                <button className={`${BTN} text-red-700`} onClick={() => setConfirmDelete(open.slug)}>🗑️ Delete</button>
              )}
            </div>
          )}
        </article>
      )}

      {!draft && !open && (
        <>
          {canPost && store && (
            <button onClick={startNew} className="w-full bevel-field p-4 text-left text-base text-gray-600 flex justify-between gap-2 cursor-text">
              <span>What do you want to share?</span><span>📷 ✏️</span>
            </button>
          )}
          {articles.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {['All', ...CATEGORIES.filter((c) => articles.some((a) => a.category === c))].map((c) => (
                <button key={c} aria-pressed={filter === c} className={`${BTN} ${filter === c ? 'bevel-inset bg-[#dfdfdf]' : ''}`} onClick={() => setFilter(c)}>{c}</button>
              ))}
            </div>
          )}
          {shown.map((a) => (
            <div key={a.slug} className="border-2 border-gray-400 bg-[#fbfbfb] hover:border-[#000080] p-3">
            <button onClick={() => { playRetroClick(soundEnabled); setNotice(null); setOpenSlug(a.slug); }}
              className="w-full text-left flex flex-col sm:flex-row gap-4 cursor-pointer">
              {firstImage(a) && <img src={src(firstImage(a))} alt="" className="w-full sm:w-44 h-28 object-cover border border-gray-500" />}
              <span className="block min-w-0">
                <span className="block text-base font-bold font-serif text-[#000080]">{a.title}</span>
                <span className="block text-[11px] font-mono text-gray-600 my-1">{a.category} · {formatDate(a.published)}</span>
                <span className="block text-sm text-gray-800">{a.summary}</span>
              </span>
            </button>
            <a href={`/articles/${a.slug}/`} target="_blank" rel="noopener" aria-label={`View more: ${a.title}`} className={`${BTN} inline-block mt-3 text-black no-underline`}>View more →</a>
            </div>
          ))}
          {!shown.length && (
            <p className="p-6 text-center text-sm font-mono text-gray-600 border border-dashed border-gray-400">
              {failed ? 'Articles could not be loaded. Please refresh the page.' : store ? 'No articles yet. Please check back soon.' : 'Loading...'}
            </p>
          )}
        </>
      )}
    </div>
  );
};
