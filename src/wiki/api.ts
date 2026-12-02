import type { ArtRecord } from '../core/types';

// Wikimedia client. All requests go through one polite queue: one request at a
// time with a short gap, a back-off on HTTP 429, and an in-memory cache, because
// Wikimedia rate-limits bursts of anonymous API calls.

const WD = 'https://www.wikidata.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const HEADERS = { 'Api-User-Agent': 'WhiteboxGallery/0.1 (browser sandbox game)' };
const GAP_MS = 250;
const PAINTING = 'Q3305213';

let chain: Promise<unknown> = Promise.resolve();
let lastAt = 0;
const cache = new Map<string, Promise<unknown>>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchJSON(base: string, params: Record<string, string>): Promise<any> {
  const url = base + '?' + new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params }).toString();
  const hit = cache.get(url);
  if (hit) return hit;
  const run = async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const wait = lastAt + GAP_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastAt = Date.now();
      const res = await fetch(url, { headers: HEADERS });
      if (res.status === 429 || res.status === 503) {
        const after = Number(res.headers.get('retry-after')) || 3 * (attempt + 1);
        await sleep(Math.min(after, 20) * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`Wikimedia returned ${res.status}`);
      return res.json();
    }
    throw new Error('Wikimedia is busy. Try again in a minute.');
  };
  const p = (chain = chain.then(run, run)) as Promise<any>;
  cache.set(url, p);
  p.catch(() => cache.delete(url));
  return p;
}

// ---------------------------------------------------------------------------

export interface Collection {
  id: string;
  label: string;
  group: 'Movements' | 'Museums';
  query: string;
  /** Allow works that are not typed as paintings (prints, drawings). */
  anyType?: boolean;
}

export const COLLECTIONS: Collection[] = [
  { id: 'renaissance', label: 'High Renaissance', group: 'Movements', query: 'haswbstatement:P135=Q1474884' },
  { id: 'baroque', label: 'Baroque', group: 'Movements', query: 'haswbstatement:P135=Q37853' },
  { id: 'dutch', label: 'Dutch Golden Age', group: 'Movements', query: 'haswbstatement:P135=Q2352880' },
  { id: 'rococo', label: 'Rococo', group: 'Movements', query: 'haswbstatement:P135=Q122960' },
  { id: 'romanticism', label: 'Romanticism', group: 'Movements', query: 'haswbstatement:P135=Q37068' },
  { id: 'hudson', label: 'Hudson River School', group: 'Movements', query: 'haswbstatement:P135=Q943853' },
  { id: 'prerapha', label: 'Pre-Raphaelites', group: 'Movements', query: 'haswbstatement:P135=Q184814' },
  { id: 'impressionism', label: 'Impressionism', group: 'Movements', query: 'haswbstatement:P135=Q40415' },
  { id: 'postimp', label: 'Post-Impressionism', group: 'Movements', query: 'haswbstatement:P135=Q166713' },
  { id: 'expressionism', label: 'Expressionism', group: 'Movements', query: 'haswbstatement:P135=Q80113' },
  { id: 'ukiyoe', label: 'Ukiyo-e', group: 'Movements', query: 'haswbstatement:P136=Q185905 -haswbstatement:P31=Q5', anyType: true },
  { id: 'rijks', label: 'Rijksmuseum', group: 'Museums', query: 'haswbstatement:P195=Q190804' },
  { id: 'met', label: 'The Met', group: 'Museums', query: 'haswbstatement:P195=Q160236' },
  { id: 'louvre', label: 'Louvre', group: 'Museums', query: 'haswbstatement:P195=Q19675' },
  { id: 'ngl', label: 'National Gallery, London', group: 'Museums', query: 'haswbstatement:P195=Q180788' },
  { id: 'nga', label: 'National Gallery of Art', group: 'Museums', query: 'haswbstatement:P195=Q214867' },
  { id: 'aic', label: 'Art Institute of Chicago', group: 'Museums', query: 'haswbstatement:P195=Q239303' },
  { id: 'mauritshuis', label: 'Mauritshuis', group: 'Museums', query: 'haswbstatement:P195=Q221092' },
  { id: 'vangogh', label: 'Van Gogh Museum', group: 'Museums', query: 'haswbstatement:P195=Q224124' },
];

export interface ArtPage {
  items: ArtRecord[];
  next: number | null;
  total: number;
}

const PAGE = 24;

/** Search Wikidata for paintings by title, artist or description. */
export function searchPaintings(text: string, offset = 0): Promise<ArtPage> {
  const q = `${text.trim()} haswbstatement:P31=${PAINTING} haswbstatement:P18`;
  return wikidataPage(q, offset);
}

export function browseCollection(c: Collection, offset = 0): Promise<ArtPage> {
  const q = `${c.query} haswbstatement:P18${c.anyType ? '' : ` haswbstatement:P31=${PAINTING}`}`;
  return wikidataPage(q, offset);
}

async function wikidataPage(srsearch: string, offset: number): Promise<ArtPage> {
  const res = await fetchJSON(WD, {
    action: 'query', list: 'search', srsearch, srlimit: String(PAGE), sroffset: String(offset), srprop: '',
  });
  const ids: string[] = (res.query?.search ?? []).map((r: any) => r.title).filter((t: string) => /^Q\d+$/.test(t));
  const total: number = res.query?.searchinfo?.totalhits ?? 0;
  const next = res.continue?.sroffset ?? null;
  const items = await artFromItems(ids);
  return { items, next, total };
}

// ---------------------------------------------------------------------------

const UNIT_TO_M: Record<string, number> = {
  Q174728: 0.01, // centimetre
  Q11573: 1, // metre
  Q174789: 0.001, // millimetre
  Q218593: 0.0254, // inch
  Q3710: 0.3048, // foot
};

function quantityM(claims: any, prop: string): number | null {
  const v = claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
  if (!v) return null;
  const unit = String(v.unit ?? '').split('/').pop() ?? '';
  const k = UNIT_TO_M[unit];
  const amount = parseFloat(v.amount);
  if (!k || !Number.isFinite(amount)) return null;
  const m = amount * k;
  return m > 0.02 && m < 40 ? m : null;
}

function formatTime(claims: any): string | undefined {
  const v = claims?.P571?.[0]?.mainsnak?.datavalue?.value;
  if (!v?.time) return undefined;
  const m = /^([+-])(\d+)-/.exec(v.time);
  if (!m) return undefined;
  const year = parseInt(m[2], 10);
  const bce = m[1] === '-';
  const p = v.precision ?? 9;
  let s: string;
  if (p >= 9) s = String(year);
  else if (p === 8) s = `${Math.floor(year / 10) * 10}s`;
  else if (p === 7) {
    const c = Math.floor((year - 1) / 100) + 1;
    s = `${c}${c % 10 === 1 && c !== 11 ? 'st' : c % 10 === 2 && c !== 12 ? 'nd' : c % 10 === 3 && c !== 13 ? 'rd' : 'th'} century`;
  } else s = String(year);
  return bce ? `${s} BCE` : s;
}

const itemId = (claims: any, prop: string): string | undefined => claims?.[prop]?.[0]?.mainsnak?.datavalue?.value?.id;

function label(entity: any): string | undefined {
  const l = entity?.labels;
  return l?.en?.value ?? l?.mul?.value ?? (l ? (Object.values(l)[0] as any)?.value : undefined);
}

async function entities(ids: string[], props: string): Promise<Record<string, any>> {
  const out: Record<string, any> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const res = await fetchJSON(WD, {
      action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props, languages: 'en|mul', languagefallback: '1',
    });
    Object.assign(out, res.entities ?? {});
  }
  return out;
}

async function artFromItems(ids: string[]): Promise<ArtRecord[]> {
  if (!ids.length) return [];
  const ents = await entities(ids, 'labels|claims');
  const creators = new Set<string>();
  for (const id of ids) {
    const c = itemId(ents[id]?.claims, 'P170');
    if (c) creators.add(c);
  }
  const creatorEnts = creators.size ? await entities([...creators], 'labels') : {};
  const files = ids.map((id) => ents[id]?.claims?.P18?.[0]?.mainsnak?.datavalue?.value as string | undefined);
  const infos = await imageInfo(files.filter((f): f is string => !!f));
  const out: ArtRecord[] = [];
  ids.forEach((id, i) => {
    const e = ents[id];
    const file = files[i];
    const info = file ? infos.get(normTitle(file)) : undefined;
    if (!e || !file || !info) return;
    const cid = itemId(e.claims, 'P170');
    let artist = (cid && label(creatorEnts[cid])) || info.artist;
    if (artist && /^(missing name|unknown|anonymous)$/i.test(artist)) artist = 'Unknown artist';
    out.push({
      qid: id,
      file,
      title: label(e) ?? file.replace(/\.[a-z]+$/i, ''),
      artist: artist && !/^Q\d+$/.test(artist) ? artist : undefined,
      date: formatTime(e.claims),
      license: info.license,
      thumb: info.thumb,
      full: info.full,
      pageUrl: info.page,
      realW: quantityM(e.claims, 'P2049'),
      realH: quantityM(e.claims, 'P2048'),
      aspect: info.aspect,
    });
  });
  return out;
}

interface Info { thumb: string; full: string; page: string; aspect: number; license?: string; artist?: string; title: string }

const normTitle = (file: string) => {
  const t = file.replace(/^File:/i, '').replace(/_/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const cleanUrl = (u: string) => u.split('?')[0];

/** Readable title from a Commons file name. */
function titleFromFile(file: string) {
  return file
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s*-\s*(Google Art Project|Google Cultural Institute|WGA\d+).*$/i, '')
    .trim();
}

/** Commons "ObjectName" is often wikitext with language labels; pick the English one. */
function cleanObjectName(raw: string, file: string) {
  if (/QS:/.test(raw)) {
    const en = /label QS:Len,"([^"]+)"/.exec(raw);
    return en ? en[1].trim() : titleFromFile(file);
  }
  const t = raw.replace(/^(English|Deutsch|Français|Español|Italiano|Nederlands):\s*/i, '').trim();
  return t && t.length < 140 ? t : titleFromFile(file);
}
const stripHtml = (s: string) => {
  const d = new DOMParser().parseFromString(s, 'text/html');
  return (d.body.textContent ?? '').replace(/\s+/g, ' ').trim();
};

/** Thumbnail URLs, aspect and licence for Commons files, keyed by normalised title. */
async function imageInfo(files: string[]): Promise<Map<string, Info>> {
  const out = new Map<string, Info>();
  for (let i = 0; i < files.length; i += 40) {
    const titles = files.slice(i, i + 40).map((f) => 'File:' + normTitle(f));
    const res = await fetchJSON(COMMONS, {
      action: 'query', titles: titles.join('|'), prop: 'imageinfo',
      iiprop: 'url|size|extmetadata|mime', iiurlwidth: '500', iiextmetadatafilter: 'LicenseShortName|Artist|ObjectName',
    });
    for (const page of res.query?.pages ?? []) {
      const ii = page.imageinfo?.[0];
      if (!ii || !ii.width || !ii.height) continue;
      if (!/^image\/(jpeg|png|tiff|webp|gif)/.test(ii.mime ?? 'image/jpeg')) continue;
      const thumb = cleanUrl(ii.thumburl ?? ii.url);
      const big = ii.responsiveUrls?.['2'] ?? ii.responsiveUrls?.['1.5'];
      const full = big ? cleanUrl(big) : ii.width <= 2048 && /jpeg|png|webp/.test(ii.mime ?? '') ? cleanUrl(ii.url) : thumb;
      const meta = ii.extmetadata ?? {};
      const title = String(page.title).replace(/^File:/, '');
      out.set(normTitle(title), {
        thumb,
        full,
        page: ii.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent('File:' + title)}`,
        aspect: ii.width / ii.height,
        license: meta.LicenseShortName?.value ? stripHtml(meta.LicenseShortName.value) : undefined,
        artist: meta.Artist?.value ? stripHtml(meta.Artist.value).slice(0, 120) : undefined,
        title: meta.ObjectName?.value ? cleanObjectName(stripHtml(meta.ObjectName.value), title) : titleFromFile(title),
      });
    }
  }
  return out;
}

/** Search all of Wikimedia Commons (any image, size unknown). */
export async function searchCommons(text: string, offset = 0): Promise<ArtPage> {
  const res = await fetchJSON(COMMONS, {
    action: 'query', list: 'search', srnamespace: '6', srsearch: `${text.trim()} filetype:bitmap`,
    srlimit: String(PAGE), sroffset: String(offset), srprop: '',
  });
  const titles: string[] = (res.query?.search ?? []).map((r: any) => String(r.title).replace(/^File:/, ''));
  const infos = await imageInfo(titles);
  const items: ArtRecord[] = [];
  for (const t of titles) {
    const info = infos.get(normTitle(t));
    if (!info) continue;
    items.push(commonsRecord(t, info));
  }
  return { items, next: res.continue?.sroffset ?? null, total: res.query?.searchinfo?.totalhits ?? 0 };
}

function commonsRecord(file: string, info: Info): ArtRecord {
  return {
    file, title: info.title, artist: info.artist, license: info.license,
    thumb: info.thumb, full: info.full, pageUrl: info.page, realW: null, realH: null, aspect: info.aspect,
  };
}

/**
 * Accepts a Commons file page, an upload.wikimedia.org image URL, a Wikidata
 * item URL, or a bare "File:..." or "Q123" and returns the artwork.
 */
export async function artFromInput(input: string): Promise<ArtRecord> {
  const s = input.trim();
  const q = /(?:^|wikidata\.org\/(?:wiki|entity)\/)(Q\d+)\b/i.exec(s);
  if (q) {
    const [art] = await artFromItems([q[1].toUpperCase()]);
    if (!art) throw new Error('That Wikidata item has no image.');
    return art;
  }
  let file: string | null = null;
  const fileMatch = /(?:^|\/wiki\/|[?&]title=)(?:File|Image):([^?#&]+)/i.exec(s);
  if (fileMatch) file = decodeURIComponent(fileMatch[1]);
  else {
    const m = /(?:upload|thumb)\.wikimedia\.org\/wikipedia\/[^/]+\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/i.exec(s);
    if (m) file = decodeURIComponent(m[1]);
  }
  if (!file) throw new Error('Paste a Wikimedia Commons file link or a Wikidata item link.');
  const infos = await imageInfo([file]);
  const info = infos.get(normTitle(file));
  if (!info) throw new Error('Could not find that file on Commons.');
  return commonsRecord(normTitle(file), info);
}

/** Size to hang a work at: true size when known, else 1 m on the long side. */
export function displaySize(a: ArtRecord, scale = 1): { w: number; h: number } {
  if (a.realW && a.realH) return { w: a.realW * scale, h: a.realH * scale };
  if (a.realW) return { w: a.realW * scale, h: (a.realW / a.aspect) * scale };
  if (a.realH) return { w: a.realH * a.aspect * scale, h: a.realH * scale };
  const long = 1 * scale;
  return a.aspect >= 1 ? { w: long, h: long / a.aspect } : { w: long * a.aspect, h: long };
}
