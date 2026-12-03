// Looks up the artworks used by the preset galleries on Wikidata and Commons
// and writes src/presets/art.json. Run with: node scripts/fetch-art.mjs
//
// Each entry is searched by title plus artist; the first result whose creator
// matches the artist is kept. The script prints what it chose so the picks can
// be checked by hand.

import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const UA = 'WhiteboxGallery/0.1 (preset builder script)';
const WD = 'https://www.wikidata.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const OUT = new URL('../src/presets/art.json', import.meta.url);

/** key: [search text, artist name fragment that must match the creator, optional QID] */
const WORKS = {
  // Renaissance to Baroque
  arnolfini: ['Arnolfini Portrait', 'Eyck'],
  primavera: ['Primavera Botticelli', 'Botticelli'],
  ermine: ['Lady with an Ermine', 'Leonardo'],
  urbino: ['Venus of Urbino', 'Titian'],
  hunters: ['Hunters in the Snow', 'Bruegel'],
  ambassadors: ['The Ambassadors Holbein', 'Holbein'],
  durer1500: ['Self-Portrait Dürer 1500', 'Dürer'],
  matthew: ['The Calling of Saint Matthew', 'Caravaggio'],
  meninas: ['Las Meninas', 'Velázquez'],
  milkmaid: ['The Milkmaid Vermeer', 'Vermeer'],
  delft: ['View of Delft', 'Vermeer'],
  sistine: ['Sistine Madonna', 'Raphael'],
  garden: ['The Garden of Earthly Delights', 'Bosch'],
  descent: ['Descent from the Cross Rubens Antwerp', 'Rubens'],
  caravjudith: ['Judith Beheading Holofernes Caravaggio', 'Caravaggio'],
  circles: ['Self-Portrait with Two Circles', 'Rembrandt'],
  rubensparis: ['The Judgement of Paris Rubens', 'Rubens'],
  // Romanticism to Realism
  swing: ['The Swing Fragonard', 'Fragonard'],
  cythera: ['Pilgrimage to Cythera Louvre', 'Watteau'],
  marat: ['The Death of Marat', 'David'],
  horatii: ['Oath of the Horatii', 'David'],
  may3: ['The Third of May 1808', 'Goya'],
  wanderer: ['Wanderer above the Sea of Fog', 'Friedrich'],
  temeraire: ['The Fighting Temeraire', 'Turner'],
  haywain: ['The Hay Wain', 'Constable'],
  medusa: ['Raft of the Medusa', 'Géricault'],
  gleaners: ['The Gleaners Millet', 'Millet'],
  ophelia: ['Ophelia Millais', 'Millais'],
  shalott: ['The Lady of Shalott Waterhouse 1888', 'Waterhouse'],
  oxbow: ['The Oxbow Thomas Cole', 'Cole'],
  desespere: ['The Desperate Man Courbet', 'Courbet'],
  liberty: ['Liberty Leading the People', 'Delacroix'],
  // Impressionism and after
  impression: ['Impression, Sunrise', 'Monet'],
  moulin: ['Bal du moulin de la Galette Renoir', 'Renoir'],
  danceclass: ['The Dance Class Degas', 'Degas'],
  folies: ['A Bar at the Folies-Bergère', 'Manet'],
  rainy: ['Paris Street; Rainy Day', 'Caillebotte'],
  jatte: ['Sunday on La Grande Jatte', 'Seurat'],
  sunflowers: ['Sunflowers Van Gogh National Gallery', 'Gogh'],
  bedroom: ['Bedroom in Arles', 'Gogh'],
  cardplayers: ['The Card Players Cézanne Orsay', 'Cézanne'],
  gauguin: ['Where Do We Come From What Are We Where Are We Going', 'Gauguin'],
  scream: ['The Scream 1893', 'Munch'],
  adele: ['Portrait of Adele Bloch-Bauer I', 'Klimt'],
  kandinsky: ['Composition VII Kandinsky', 'Kandinsky'],
  waterlilies: ['Water Lilies Monet', 'Monet'],
  stvictoire: ['Mont Sainte-Victoire Cézanne', 'Cézanne'],
  // Japanese prints
  wave: ['The Great Wave off Kanagawa', 'Hokusai'],
  redfuji: ['Fine Wind, Clear Morning', 'Hokusai'],
  thunder: ['Thunderstorm Beneath the Summit', 'Hokusai'],
  kirifuri: ['Kirifuri Waterfall', 'Hokusai'],
  ejiri: ['Ejiri in Suruga Province', 'Hokusai'],
  shower: ['Sudden Shower over Shin-Ōhashi', 'Hiroshige'],
  plum: ['Plum Park in Kameido', 'Hiroshige'],
  kambara: ['Kanbara Fifty-three Stations Tokaido', 'Hiroshige'],
  fireworks: ['Fireworks at Ryōgoku', 'Hiroshige'],
  beauties: ['Three Beauties of the Present Day', 'Utamaro'],
  sharaku: ['Ōtani Oniji III as Yakko Edobei', 'Sharaku'],
  takiyasha: ['Takiyasha the Witch and the Skeleton Spectre', 'Kuniyoshi'],
  // Women artists
  judith: ['Judith Slaying Holofernes Uffizi', 'Gentileschi'],
  sofonisba: ['Self-Portrait at the Easel Sofonisba', 'Anguissola'],
  leyster: ['Self-Portrait Judith Leyster', 'Leyster'],
  peeters: ['Still Life with Cheeses, Artichoke, and Cherries', 'Peeters'],
  ruysch: ['Flowers in a Vase Rachel Ruysch', 'Ruysch'],
  fontana: ['Minerva Dressing Lavinia Fontana', 'Fontana'],
  vigee: ['Self-portrait in a Straw Hat Vigée', 'Vigée'],
  labille: ['Self-Portrait with Two Pupils', 'Labille-Guiard'],
  kauffman: ['Cornelia, Mother of the Gracchi Kauffman', 'Kauffman'],
  bonheur: ['The Horse Fair Rosa Bonheur', 'Bonheur'],
  cassatt: ['The Child Bath Mary Cassatt', 'Cassatt'],
  morisot: ['The Cradle Berthe Morisot', 'Morisot'],
  gonzales: ['A Box at the Théâtre des Italiens', 'Gonzalès'],
  afklint: ['The Ten Largest, No. 7, Adulthood', 'Klint'],
  valadon: ['Suzanne Valadon painting', 'Valadon'],
  modersohn: ['Selbstbildnis am 6 Hochzeitstag', 'Modersohn'],
  // Toward Abstraction (artists who died before 1956)
  kcomp8: ['Composition VIII Kandinsky', 'Kandinsky'],
  kyrb: ['Yellow-Red-Blue Kandinsky', 'Kandinsky'],
  kimpro: ['Improvisation 28 second version Kandinsky', 'Kandinsky'],
  mgray: ['Gray Tree Mondrian', 'Mondrian'],
  mrby: ['Composition II in Red Blue and Yellow Mondrian', 'Mondrian'],
  blacksq: ['Black Square Malevich 1915', 'Malevich'],
  suprem: ['Suprematist Composition Malevich', 'Malevich'],
  senecio: ['Senecio Klee', 'Klee'],
  castle: ['Castle and Sun Klee', 'Klee'],
  windows: ['Simultaneous Windows on the City Delaunay', 'Delaunay'],
  fate: ['The Fate of the Animals Marc', 'Marc'],
  bluehorse: ['Blue Horse I Franz Marc', 'Marc'],
  cityrises: ['The City Rises Boccioni', 'Boccioni'],
  popova: ['Painterly Architectonic Popova', 'Popova'],
  legercity: ['La Ville Fernand Leger', 'Léger'],
  grispicasso: ['Portrait of Pablo Picasso Juan Gris', 'Gris'],
  // Ink and Gold: Chinese painting, Persian and Mughal miniatures
  fankuan: ['Travelers among Mountains and Streams', 'Fan Kuan'],
  guoxi: ['Early Spring Guo Xi', 'Guo Xi'],
  qingming: ['Along the River During the Qingming Festival', 'Zhang Zeduan'],
  hanxizai: ['The Night Revels of Han Xizai', 'Gu', 'Q7194972'],
  qiaohua: ['Autumn Colors on the Qiao and Hua Mountains', 'Zhao', 'Q59168132'],
  xiaoxiang: ['Xiao and Xiang Rivers', 'Dong', 'Q47507824'],
  riverbank: ['Riverbank', 'Dong', 'Q78872061'],
  listenqin: ['Listening to the Qin', 'Huizong', 'Q116459640'],
  lamplight: ['Waiting for Guests by Lamplight', 'Ma Lin', 'Q121362721'],
  rongxi: ['The Rongxi Studio', 'Ni Zan', 'Q121366761'],
  mayuan: ['Walking on a Mountain Path in Spring', 'Ma Yuan'],
  cranes: ['Auspicious Cranes', 'Huizong', 'Q60992034'],
  fuchun: ['Dwelling in the Fuchun Mountains', 'Huang Gongwang'],
  licheng: ['A Solitary Temple Amid Clearing Peaks', 'Li Cheng'],
  yusuf: ['The Seduction of Yusuf Behzad', 'Behzad'],
  rezalovers: ['Lovers Abbasi', 'Abbas'],
  sufi: ['Jahangir Preferring a Sufi Shaikh to Kings', 'Bichitr'],
  // Northern Renaissance
  weyden: ['The Descent from the Cross van der Weyden Prado', 'Weyden'],
  ghent: ['Ghent Altarpiece', 'Eyck'],
  rolin: ['Madonna of Chancellor Rolin', 'Eyck'],
  portinari: ['Portinari Altarpiece', 'Goes'],
  haywaintrip: ['The Haywain Triptych', 'Bosch'],
  babel: ['The Tower of Babel Bruegel Vienna', 'Bruegel'],
  proverbs: ['Netherlandish Proverbs', 'Bruegel'],
  triumph: ['The Triumph of Death Bruegel', 'Bruegel'],
  adameve: ['Adam and Eve Dürer Prado', 'Dürer'],
  hare: ['Young Hare Dürer', 'Dürer'],
  christus: ['Portrait of a Young Girl Petrus Christus', 'Christus'],
  moneylender: ['The Moneylender and His Wife', 'Mass', 'Q2892964'],
  weydenlady: ['Portrait of a Lady van der Weyden Washington', 'Weyden'],
  issus: ['The Battle of Alexander at Issus Altdorfer', 'Altdorfer'],
  // Art Nouveau and Symbolism
  kiss: ['The Kiss Klimt', 'Klimt'],
  klimtjudith: ['Judith and the Head of Holofernes Klimt', 'Klimt'],
  gismonda: ['Gismonda Mucha', 'Mucha'],
  zodiac: ['Zodiac Mucha', 'Mucha'],
  apparition: ['The Apparition Moreau', 'Moreau'],
  cyclops: ['The Cyclops Redon', 'Redon'],
  isle: ['Isle of the Dead Böcklin Basel', 'Böcklin'],
  khnopff: ['I Lock My Door Upon Myself', 'Khnopff'],
  brides: ['The Three Brides Toorop', 'Toorop'],
  sin: ['The Sin Franz von Stuck', 'Stuck'],
  stairs: ['The Golden Stairs Burne-Jones', 'Burne-Jones'],
  angel: ['The Wounded Angel Simberg', 'Simberg'],
  fisherman: ['The Poor Fisherman Puvis', 'Puvis'],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;
async function api(base, params) {
  const url = base + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let attempt = 0; attempt < 5; attempt++) {
    const wait = last + 400 - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.status === 429) { await sleep((Number(res.headers.get('retry-after')) || 5) * 1000); continue; }
    if (!res.ok) throw new Error(res.status + ' ' + url);
    return res.json();
  }
  throw new Error('rate limited: ' + url);
}

const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const label = (e) => e?.labels?.en?.value ?? e?.labels?.mul?.value ?? (e?.labels ? Object.values(e.labels)[0]?.value : undefined);
const claim = (e, p) => e?.claims?.[p]?.[0]?.mainsnak?.datavalue?.value;
const UNIT = { Q174728: 0.01, Q11573: 1, Q174789: 0.001, Q218593: 0.0254 };
const qty = (e, p) => {
  const v = claim(e, p);
  if (!v) return null;
  const k = UNIT[String(v.unit).split('/').pop()];
  const m = k ? parseFloat(v.amount) * k : NaN;
  return m > 0.05 && m < 40 ? Math.round(m * 1000) / 1000 : null;
};
const year = (e) => {
  const v = claim(e, 'P571');
  const m = v && /^([+-])(\d+)/.exec(v.time);
  if (!m) return undefined;
  const y = parseInt(m[2], 10);
  return v.precision === 8 ? `${Math.floor(y / 10) * 10}s` : v.precision === 7 ? `${Math.floor((y - 1) / 100) + 1}th century` : String(y);
};
const strip = (s) => String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

async function entities(ids, props) {
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const r = await api(WD, { action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props, languages: 'en|mul', languagefallback: '1' });
    Object.assign(out, r.entities);
  }
  return out;
}

const existing = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const chosen = {};
for (const [key, [text, artist, qid]] of Object.entries(WORKS)) {
  if (existing[key]) { chosen[key] = existing[key]; continue; }
  let ids = qid ? [qid] : [];
  if (!ids.length) {
    // CirrusSearch treats some punctuation as syntax, so search plain words.
    const words = text.replace(/[?;:!"'(),.]/g, ' ').replace(/\s+/g, ' ').trim();
    const r = await api(WD, { action: 'query', list: 'search', srsearch: `${words} haswbstatement:P18`, srlimit: '8', srprop: '' });
    if (!r.query) { console.log(`!! ${key}: search error ${JSON.stringify(r.error ?? r).slice(0, 160)}`); continue; }
    ids = r.query.search.map((s) => s.title).filter((t) => /^Q\d+$/.test(t));
    if (!ids.length) { console.log(`!! ${key}: no results for "${words}"`); continue; }
  }
  const ents = await entities(ids, 'labels|claims');
  const creators = [...new Set(ids.map((id) => claim(ents[id], 'P170')?.id).filter(Boolean))];
  const cents = creators.length ? await entities(creators, 'labels') : {};
  const hit = ids.find((id) => {
    const c = claim(ents[id], 'P170')?.id;
    return c && fold(label(cents[c]) ?? '').includes(fold(artist)) && claim(ents[id], 'P18');
  });
  if (!hit) { console.log(`!! ${key}: no match for "${text}"`); continue; }
  const e = ents[hit];
  chosen[key] = { qid: hit, title: label(e), artist: label(cents[claim(e, 'P170').id]), date: year(e), file: claim(e, 'P18'), realW: qty(e, 'P2049'), realH: qty(e, 'P2048') };
  console.log(`.. ${key}: ${chosen[key].title} / ${chosen[key].artist}`);
  writeFileSync(OUT, JSON.stringify(chosen, null, 1));
}

// Image URLs and licences from Commons.
const keys = Object.keys(chosen).filter((k) => !chosen[k].thumb);
for (let i = 0; i < keys.length; i += 40) {
  const batch = keys.slice(i, i + 40);
  const r = await api(COMMONS, {
    action: 'query', titles: batch.map((k) => 'File:' + chosen[k].file).join('|'), prop: 'imageinfo',
    iiprop: 'url|size|extmetadata', iiurlwidth: '500', iiextmetadatafilter: 'LicenseShortName',
  });
  const byTitle = new Map();
  for (const n of r.query.normalized ?? []) byTitle.set(n.to, n.from);
  for (const page of r.query.pages) {
    const ii = page.imageinfo?.[0];
    if (!ii) continue;
    const from = (byTitle.get(page.title) ?? page.title).replace(/^File:/, '');
    for (const k of batch) {
      if (chosen[k].file !== from && 'File:' + chosen[k].file !== byTitle.get(page.title) && page.title !== 'File:' + chosen[k].file.replace(/_/g, ' ')) continue;
      chosen[k].thumb = ii.thumburl.split('?')[0];
      chosen[k].full = (ii.responsiveUrls?.['2'] ?? ii.thumburl).split('?')[0];
      chosen[k].pageUrl = ii.descriptionurl;
      chosen[k].aspect = Math.round((ii.width / ii.height) * 10000) / 10000;
      chosen[k].license = strip(ii.extmetadata?.LicenseShortName?.value ?? 'See Commons');
    }
  }
}

// Wide works (handscrolls, triptychs) need far more pixels across than the
// default 1280: fetch the largest size Commons serves (3840 px) for them.
const wide = Object.keys(chosen).filter((k) => chosen[k].aspect >= 1.6 && !chosen[k].fullWidth);
for (let i = 0; i < wide.length; i += 40) {
  const batch = wide.slice(i, i + 40);
  const r = await api(COMMONS, { action: 'query', titles: batch.map((k) => 'File:' + chosen[k].file).join('|'), prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: '3840' });
  const byTitle = new Map();
  for (const n of r.query.normalized ?? []) byTitle.set(n.to, n.from);
  for (const page of r.query.pages) {
    const ii = page.imageinfo?.[0];
    if (!ii) continue;
    const from = (byTitle.get(page.title) ?? page.title).replace(/^File:/, '');
    for (const k of batch) {
      if (chosen[k].file !== from && chosen[k].file.replace(/_/g, ' ') !== page.title.replace(/^File:/, '')) continue;
      const big = ii.thumburl && ii.thumbwidth <= ii.width ? ii.thumburl : ii.url;
      chosen[k].full = big.split('?')[0];
      chosen[k].fullWidth = Math.min(ii.thumbwidth ?? ii.width, ii.width);
    }
  }
}

for (const [k, v] of Object.entries(chosen)) {
  console.log(`${k.padEnd(12)} ${v.qid.padEnd(10)} ${(v.title ?? '').slice(0, 42).padEnd(42)} ${(v.artist ?? '').slice(0, 22).padEnd(22)} ${String(v.realW).padEnd(6)}×${String(v.realH).padEnd(6)} ${v.license ?? 'NO IMAGE INFO'}`);
}
writeFileSync(OUT, JSON.stringify(chosen, null, 1));
console.log(`\nwrote ${Object.keys(chosen).length} works`);
