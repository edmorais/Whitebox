import { useEffect, useRef, useState } from 'react';
import { useClosing } from './motion';
import type { ArtRecord } from '../core/types';
import { useUI } from '../state/ui';
import { COLLECTIONS, artFromInput, browseCollection, displaySize, searchCommons, searchPaintings, type ArtPage, type Collection } from '../wiki/api';
import { Icon } from './icons';

type Tab = 'search' | 'browse' | 'link' | 'recent';
type Source = 'wikidata' | 'commons';

function sizeLabel(a: ArtRecord) {
  if (!a.realW && !a.realH) return 'size unknown';
  const s = displaySize(a);
  return `${Math.round(s.w * 100)} × ${Math.round(s.h * 100)} cm`;
}

function ArtGrid({ items, onPick }: { items: ArtRecord[]; onPick: (a: ArtRecord) => void }) {
  const tool = useUI((s) => s.tool);
  return (
    <div className="grid-art">
      {items.map((a) => (
        <button
          key={(a.qid ?? '') + a.file}
          className={`art ${tool.t === 'painting' && tool.art.file === a.file ? 'on' : ''}`}
          onClick={() => onPick(a)}
          title={`${a.title}${a.artist ? ' — ' + a.artist : ''}${a.date ? ', ' + a.date : ''}\n${sizeLabel(a)}${a.license ? ' · ' + a.license : ''}`}
        >
          <div className="img" style={{ backgroundImage: `url("${a.thumb}")` }}>
            {(a.realW || a.realH) && <span className="size">{sizeLabel(a)}</span>}
          </div>
          <div className="t">{a.title}</div>
          <div className="a">{[a.artist, a.date].filter(Boolean).join(', ') || ' '}</div>
        </button>
      ))}
    </div>
  );
}

/** Paged results with a "more" button. */
function useResults() {
  const [items, setItems] = useState<ArtRecord[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = useRef(0);
  const load = async (fetchPage: (offset: number) => Promise<ArtPage>, append = false) => {
    const id = ++run.current;
    setBusy(true);
    setError('');
    try {
      const page = await fetchPage(append && next ? next : 0);
      if (id !== run.current) return;
      setItems(append ? (prev) => [...prev, ...page.items] : page.items);
      setNext(page.next);
      setTotal(page.total);
    } catch (e) {
      if (id === run.current) setError(e instanceof Error ? e.message : 'Wikimedia could not be reached.');
    } finally {
      if (id === run.current) setBusy(false);
    }
  };
  return { items, next, total, busy, error, load };
}

export function ArtBrowser() {
  const closing = useClosing();
  const [tab, setTab] = useState<Tab>('search');
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<Source>('wikidata');
  const [collection, setCollection] = useState<Collection | null>(null);
  const [link, setLink] = useState('');
  const [linkState, setLinkState] = useState<{ busy: boolean; error: string; art: ArtRecord | null }>({ busy: false, error: '', art: null });
  const search = useResults();
  const browse = useResults();
  const recent = useUI((s) => s.recentArt);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastQuery = useRef<{ q: string; s: Source } | null>(null);

  useEffect(() => { if (tab === 'search') inputRef.current?.focus(); }, [tab]);

  const pick = (a: ArtRecord) => {
    const ui = useUI.getState();
    ui.set({ tool: { t: 'painting', art: a }, selection: null });
    ui.toast(`Click a wall to hang “${a.title}”.`);
  };

  const doSearch = (append = false) => {
    const q = query.trim();
    if (!q) return;
    lastQuery.current = { q, s: source };
    const fn = source === 'wikidata' ? searchPaintings : searchCommons;
    void search.load((o) => fn(q, o), append);
  };

  const pickCollection = (c: Collection) => {
    setCollection(c);
    void browse.load((o) => browseCollection(c, o));
  };

  const doLink = async () => {
    if (!link.trim()) return;
    setLinkState({ busy: true, error: '', art: null });
    try {
      const art = await artFromInput(link);
      setLinkState({ busy: false, error: '', art });
    } catch (e) {
      setLinkState({ busy: false, error: e instanceof Error ? e.message : 'Could not read that link.', art: null });
    }
  };

  return (
    <div className={`drawer panel ${closing ? 'closing' : ''}`} onKeyDown={(e) => e.stopPropagation()}>
      <header>
        <h2>Art from Wikimedia</h2>
        <button className="btn ghost" onClick={() => useUI.getState().set({ panel: 'none' })} title="Close (Esc)"><Icon name="close" /></button>
      </header>
      <div style={{ padding: '0 12px 8px' }}>
        <div className="seg">
          {(['search', 'browse', 'link', 'recent'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {{ search: 'Search', browse: 'Collections', link: 'Paste link', recent: 'Recent' }[t]}
            </button>
          ))}
        </div>
      </div>
      <div className="body">
        {tab === 'search' && (
          <>
            <form className="search" onSubmit={(e) => { e.preventDefault(); doSearch(); }}>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={source === 'wikidata' ? 'Title, artist or subject, e.g. Vermeer' : 'Anything on Commons'}
                onKeyDown={(e) => { if (e.key === 'Escape') useUI.getState().set({ panel: 'none' }); }}
              />
              <button className="btn primary" type="submit">Search</button>
            </form>
            <div className="row small muted" style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
              <span className="seg">
                <button className={source === 'wikidata' ? 'on' : ''} onClick={() => setSource('wikidata')} title="Paintings catalogued on Wikidata, usually with their real size">Paintings</button>
                <button className={source === 'commons' ? 'on' : ''} onClick={() => setSource('commons')} title="Any image file on Wikimedia Commons (size unknown)">All of Commons</button>
              </span>
              {source === 'wikidata' ? 'True size when known' : 'Hung 1 m on the long side'}
            </div>
            {search.error && <div className="status err">{search.error}</div>}
            {!search.busy && !search.error && lastQuery.current && search.items.length === 0 && (
              <div className="empty">
                <Icon name="image" size={28} />
                <b>Nothing found for “{lastQuery.current.q}”</b>
                <span>Try an artist's name, a title, or a movement such as “impressionism”. You can also paste a Commons link.</span>
              </div>
            )}
            {!lastQuery.current && !search.busy && (
              <div className="status small">
                Search Wikidata’s catalogue of paintings. Works come from Wikimedia Commons under free licences, and most are public domain.
              </div>
            )}
            <ArtGrid items={search.items} onPick={pick} />
            {search.busy && <div className="status">Searching Wikimedia…</div>}
            {!search.busy && search.next !== null && search.items.length > 0 && (
              <div className="status"><button className="btn" onClick={() => doSearch(true)}>More ({search.total.toLocaleString()} found)</button></div>
            )}
          </>
        )}
        {tab === 'browse' && (
          <>
            <div className="collections">
              {(['Movements', 'Museums'] as const).map((g) => (
                <div key={g} style={{ display: 'contents' }}>
                  <h4>{g}</h4>
                  {COLLECTIONS.filter((c) => c.group === g).map((c) => (
                    <button key={c.id} className={`pill ${collection?.id === c.id ? 'on' : ''}`} onClick={() => pickCollection(c)}>{c.label}</button>
                  ))}
                </div>
              ))}
            </div>
            {browse.error && <div className="status err">{browse.error}</div>}
            <ArtGrid items={browse.items} onPick={pick} />
            {browse.busy && <div className="status">Loading…</div>}
            {!browse.busy && collection && browse.next !== null && browse.items.length > 0 && (
              <div className="status"><button className="btn" onClick={() => void browse.load((o) => browseCollection(collection, o), true)}>More</button></div>
            )}
          </>
        )}
        {tab === 'link' && (
          <>
            <form className="search" onSubmit={(e) => { e.preventDefault(); void doLink(); }}>
              <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="commons.wikimedia.org/wiki/File:… or a Wikidata Q-id" autoFocus />
              <button className="btn primary" type="submit"><Icon name="link" /> Get</button>
            </form>
            <p className="small muted">
              Paste a Wikimedia Commons file page, an upload.wikimedia.org image link, or a Wikidata item (such as Q45585). Wikidata items hang at their real size.
            </p>
            {linkState.busy && <div className="status">Looking it up…</div>}
            {linkState.error && <div className="status err">{linkState.error}</div>}
            {linkState.art && <ArtGrid items={[linkState.art]} onPick={pick} />}
          </>
        )}
        {tab === 'recent' && (
          <>
            {recent.length === 0 ? <div className="status">Works you hang show up here.</div> : <ArtGrid items={recent} onPick={pick} />}
          </>
        )}
      </div>
    </div>
  );
}
