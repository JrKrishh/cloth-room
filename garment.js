// CLOTH ROOM garment engine: real garments hanging on a rail, live.
// Each garment is cut from a flat sewing pattern: a front and a back panel,
// joined where a tailor would sew them (shoulders, sides, sleeves, inseams)
// and left open at the neck, cuffs and hem. The two panels are simulated as
// cloth (Verlet), hung on a hanger, moved by a breeze, and can be grabbed.
//
//   <div data-garment data-product="heavy-tee"></div>
//   <script type="module" src="garment.js"></script>
//
// Headings on the page that start with a product name ("HEAVY TEE", ...) swap
// the garment as they pass the reading line, so native text blocks drive it.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

export const RAIL_Y = 1.2;
export const RAIL_R = 0.016;          // the rail's radius: hooks rest on its top
export const TOP_Y = RAIL_Y - 0.17;   // the garment's top edge sits here, on the hanger
const SLIP = 0.008;                   // how far the back panel may slide, in its plane, from behind the front (m)

// ----------------------------------------------------------------- fabrics ---
// bias/bend: shear and bending stiffness; gravity, aero (how much the air moves it) and damping
// set how heavy or floaty it is; gap: panel thickness; the rest is the look of the surface.
export const FABRICS = {
  jersey:   { bias: 0.5,  bend: 0.3,  gravity: 1.0,  damping: 0.986, aero: 2.3, gap: 0.014, roughness: 0.86, sheen: 0.4,  sheenRoughness: 0.8,  normal: 0.5,  aniso: 0,    weave: 'knit', stitch: 0.004 },
  poplin:   { bias: 0.25, bend: 0.4,  gravity: 0.95, damping: 0.987, aero: 2.7, gap: 0.02,  roughness: 0.8,  sheen: 0.2,  sheenRoughness: 0.85, normal: 0.35, aniso: 0,    weave: 'plain', stitch: 0.003 },
  satin:    { bias: 0.14, bend: 0.12, gravity: 0.9,  damping: 0.992, aero: 3.4, gap: 0.012, roughness: 0.22, sheen: 0.55, sheenRoughness: 0.28,  normal: 0.06, aniso: 0.75, weave: 'plain', stitch: 0.002 },
  tricot:   { bias: 0.45, bend: 0.22, gravity: 1.0,  damping: 0.988, aero: 2.5, gap: 0.016, roughness: 0.5,  sheen: 0.65, sheenRoughness: 0.42, normal: 0.22, aniso: 0.15, weave: 'knit', stitch: 0.0025 },
  denim:    { bias: 0.6,  bend: 0.65, gravity: 1.05, damping: 0.983, aero: 1.8, gap: 0.026, roughness: 0.9,  sheen: 0.15, sheenRoughness: 0.9,  normal: 0.6,  aniso: 0,    weave: 'twill', stitch: 0.003 },
  twill:    { bias: 0.5,  bend: 0.5,  gravity: 1.0,  damping: 0.985, aero: 2.1, gap: 0.022, roughness: 0.84, sheen: 0.18, sheenRoughness: 0.85, normal: 0.45, aniso: 0,    weave: 'twill', stitch: 0.0025 },
  corduroy: { bias: 0.55, bend: 0.55, gravity: 1.05, damping: 0.983, aero: 1.9, gap: 0.028, roughness: 0.9,  sheen: 0.6,  sheenRoughness: 0.55, normal: 0.75, aniso: 0,    weave: 'rib', stitch: 0.004 },
  linen:    { bias: 0.32, bend: 0.45, gravity: 0.95, damping: 0.986, aero: 2.6, gap: 0.02,  roughness: 0.93, sheen: 0.12, sheenRoughness: 0.9,  normal: 0.55, aniso: 0,    weave: 'plain', stitch: 0.0035 },
  chiffon:  { bias: 0.12, bend: 0.1,  gravity: 0.8,  damping: 0.994, aero: 4.2, gap: 0.008, roughness: 0.6,  sheen: 0.35, sheenRoughness: 0.5,  normal: 0.05, aniso: 0,    weave: 'plain', stitch: 0.0015 },
  nylon:    { bias: 0.35, bend: 0.42, gravity: 0.92, damping: 0.989, aero: 3.0, gap: 0.014, roughness: 0.38, sheen: 0.45, sheenRoughness: 0.4,  normal: 0.1,  aniso: 0.3,  weave: 'plain', stitch: 0.0015 },
  knit:     { bias: 0.4,  bend: 0.14, gravity: 1.1,  damping: 0.982, aero: 1.6, gap: 0.03,  roughness: 0.95, sheen: 0.6,  sheenRoughness: 0.85, normal: 0.9,  aniso: 0,    weave: 'knit', stitch: 0.007 },
  fleece:   { bias: 0.5,  bend: 0.25, gravity: 1.0,  damping: 0.984, aero: 2.0, gap: 0.028, roughness: 0.97, sheen: 0.35, sheenRoughness: 0.9,  normal: 0.15, aniso: 0,    weave: 'knit', stitch: 0.003 },
  velvet:   { bias: 0.3,  bend: 0.18, gravity: 1.08, damping: 0.985, aero: 1.9, gap: 0.022, roughness: 0.75, sheen: 1.0,  sheenRoughness: 0.45, normal: 0.08, aniso: 0,    weave: 'plain', stitch: 0.002 },
};
// a catalog may name a fabric this file does not know yet: hang it as poplin
export const fabricOf = (name) => FABRICS[name] || FABRICS.poplin;

// ---------------------------------------------------------------- patterns ---
// Outline points [x, y, type of the edge from this point to the next], metres,
// origin at the top centre, the garment hanging down (y negative).
// 'shoulder' and 'seam' edges join front to back; 'open' and 'waist' do not.
const PATTERNS = {
  tee: [
    [-0.085, 0, 'shoulder'], [-0.235, -0.05, 'seam'], [-0.395, -0.15, 'open'], [-0.33, -0.27, 'seam'],
    [-0.265, -0.22, 'seam'], [-0.265, -0.72, 'open'], [0.265, -0.72, 'seam'], [0.265, -0.22, 'seam'],
    [0.33, -0.27, 'open'], [0.395, -0.15, 'seam'], [0.235, -0.05, 'shoulder'], [0.085, 0, 'open'],
    [0.05, -0.045, 'open'], [0, -0.06, 'open'], [-0.05, -0.045, 'open'],
  ],
  dress: [
    [-0.09, 0, 'shoulder'], [-0.2, -0.04, 'seam'], [-0.27, -0.1, 'open'], [-0.215, -0.2, 'seam'],
    [-0.18, -0.38, 'seam'], [-0.42, -1.02, 'open'], [0.42, -1.02, 'seam'], [0.18, -0.38, 'seam'],
    [0.215, -0.2, 'open'], [0.27, -0.1, 'seam'], [0.2, -0.04, 'shoulder'], [0.09, 0, 'open'],
    [0.06, -0.07, 'open'], [0, -0.09, 'open'], [-0.06, -0.07, 'open'],
  ],
  slip: [
    [-0.155, -0.032, 'shoulder'], [-0.1, -0.014, 'open'], [-0.115, -0.2, 'open'], [0, -0.3, 'open'],
    [0.115, -0.2, 'open'], [0.1, -0.014, 'shoulder'], [0.155, -0.032, 'open'], [0.165, -0.2, 'open'],
    [0.2, -0.3, 'seam'], [0.19, -0.42, 'seam'], [0.36, -1.0, 'open'], [-0.36, -1.0, 'seam'],
    [-0.19, -0.42, 'seam'], [-0.2, -0.3, 'open'], [-0.165, -0.2, 'open'],
  ],
  pants: [
    [-0.2, 0, 'waist'], [0.2, 0, 'seam'], [0.255, -0.22, 'seam'], [0.19, -0.98, 'open'],
    [0.04, -0.98, 'seam'], [0, -0.33, 'seam'], [-0.04, -0.98, 'open'], [-0.19, -0.98, 'seam'],
    [-0.255, -0.22, 'seam'],
  ],
};

// what holds each garment on its hanger (g: the garment being cut, for its clip positions)
const HOLD = {
  shoulders: (p) => p.edge === 'shoulder' && Math.abs(p.x) <= 0.205,
  straps: (p) => p.edge === 'shoulder',
  clips: (p, g) => p.edge === 'waist' && Math.min(Math.abs(p.x - g.clipX[0]), Math.abs(p.x - g.clipX[1])) < 0.03,
};

// a clip hanger grips the waistband 15% in from each end of the garment's own waist edge
function clipPoints(outline) {
  let lo = Infinity, hi = -Infinity;
  outline.forEach((p, i) => {
    if (p[2] !== 'waist') return;
    const q = outline[(i + 1) % outline.length];
    lo = Math.min(lo, p[0], q[0]);
    hi = Math.max(hi, p[0], q[0]);
  });
  if (!(hi > lo)) return [-0.15, 0.15];
  const w = hi - lo;
  return [lo + 0.15 * w, hi - 0.15 * w];
}

// Where a clip hanger grips the garment, one clip each side, on the edge that holds it: the waistband
// of trousers and skirts (clipX), the shoulders of tops and dresses, the tops of straps. [x, y] each,
// y the held edge's height there (0 is the garment's top).
function clipPlaces(outline, hold, clipX) {
  const kind = hold === 'clips' ? 'waist' : 'shoulder';
  const segs = [];
  outline.forEach((p, i) => {
    if (p[2] !== kind) return;
    const q = outline[(i + 1) % outline.length];
    segs.push([p[0], p[1], q[0], q[1]]);
  });
  if (!segs.length) return [[-0.15, 0], [0.15, 0]];
  const yAt = (x) => {                       // the highest held edge over x (or the nearest, if none is)
    let over = -Infinity, near = 0, bd = Infinity;
    for (const [ax, ay, bx, by] of segs) {
      const t = bx === ax ? 0 : Math.max(0, Math.min(1, (x - ax) / (bx - ax)));
      const d = Math.abs(ax + (bx - ax) * t - x), y = ay + (by - ay) * t;
      if (d < 1e-6) over = Math.max(over, y);
      if (d < bd) { bd = d; near = y; }
    }
    return over > -Infinity ? over : near;
  };
  if (hold === 'clips') return clipX.map((x) => [x, yAt(x)]);
  const side = (s) => {                      // the middle of the held stretch on one side
    let lo = Infinity, hi = -Infinity;
    for (const [ax, , bx] of segs) {
      for (const x of [ax, bx]) if (x * s > 0.005) { lo = Math.min(lo, Math.abs(x)); hi = Math.max(hi, Math.abs(x)); }
    }
    if (!(hi >= lo)) return null;
    if (hold === 'shoulders') hi = Math.max(lo, Math.min(hi, 0.205));   // as far out as HOLD.shoulders holds
    const x = (s * (lo + hi)) / 2;
    return [x, yAt(x)];
  };
  let L = side(-1), R = side(1);
  if (!L && !R) return [[-0.15, 0], [0.15, 0]];
  L = L || [-R[0], R[1]];
  R = R || [-L[0], L[1]];
  return [L, R];
}

// --------------------------------------------------------------- products ---
// The drawn garments of the single-rail stage (mountGarments). The rack hangs the catalog instead.
export const PRODUCTS = {
  'heavy-tee': {
    name: 'HEAVY TEE', pattern: 'tee', fabric: 'jersey', hold: 'shoulders', hanger: 'wood',
    tag: 'HEAVY TEE · 240 GSM COTTON JERSEY · BOXY FIT',
    paint: { kind: 'solid', base: '#e7e0d1', speckle: 0.5, print: 'chest' },
  },
  'stripe-tee': {
    name: 'STRIPE TEE', pattern: 'tee', fabric: 'jersey', hold: 'shoulders', hanger: 'wood',
    tag: 'STRIPE TEE · 200 GSM YARN-DYED JERSEY',
    paint: { kind: 'stripes', a: '#1f2b4a', b: '#ebe4d4', aw: 0.012, bw: 0.019 },
  },
  'gingham-dress': {
    name: 'GINGHAM DRESS', pattern: 'dress', fabric: 'poplin', hold: 'shoulders', hanger: 'wood',
    tag: 'GINGHAM DRESS · COTTON POPLIN · A-LINE MIDI',
    paint: { kind: 'gingham', full: '#9c3b33', mid: '#c98a80', white: '#f1ebe0', size: 0.009 },
  },
  'slip-dress': {
    name: 'SLIP DRESS', pattern: 'slip', fabric: 'satin', hold: 'straps', hanger: 'wood',
    tag: 'SLIP DRESS · SATIN · BIAS CUT MIDI',
    paint: { kind: 'solid', base: '#d6bd93', speckle: 0 },
  },
  'track-pants': {
    name: 'TRACK PANTS', pattern: 'pants', fabric: 'tricot', hold: 'clips', hanger: 'clip',
    tag: 'TRACK PANTS · RECYCLED TRICOT · TAPERED, CUFFED',
    paint: { kind: 'track', base: '#1b2340', stripe: '#ece4d2', rib: '#141a31' },
  },
};

// ---------------------------------------------------------------- catalog ---
// assets/catalog.json: { categories: [{ id, name, items: [product id] }],
//   products: { id: { name, price, fabric, hold, hanger, tag, photo } } }
// Each photo is a garment made from a photo of real clothes (photo2garment.py):
// assets/garments/<photo>.json holds the traced outline (the sewing pattern) and the texture
// files (the fabric). Paths resolve against this module, so the page may live anywhere.
const ASSETS = new URL('./assets/', import.meta.url);
const GARMENTS = new URL('garments/', ASSETS);

// GitHub Pages now and then answers 503 (a live check on 11 Dec lost a garment to one), and a connection
// can drop: one more try after a moment before a file is given up
async function fetchRetry(url) {
  try {
    const r = await fetch(url);
    if (r.status < 500 && r.status !== 429) return r;
  } catch (e) { /* (the connection failed: try again) */ }
  await new Promise((res) => setTimeout(res, 800));
  return fetch(url);
}

const getJSON = (url) => fetchRetry(url).then((r) => {
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
});

// photo -> its picture files, as the catalog names them (so they can load alongside its description)
const pictures = new Map();

export const loadCatalog = () => getJSON(new URL('catalog.json', ASSETS)).then((c) => {
  for (const p of Object.values(c.products || {})) if (p.front) pictures.set(p.photo, p.back ? [p.front, p.back] : [p.front]);
  return c;
});

// Textures decode off the main thread where the browser decodes ImageBitmaps right
// (the same test three.js's GLTFLoader uses); elsewhere they load as plain images.
const UA = typeof navigator === 'undefined' ? '' : navigator.userAgent;
const SAFARI = /^((?!chrome|android).)*safari/i.test(UA) ? +(UA.match(/Version\/(\d+)/) || [0, 0])[1] : 0;
const FIREFOX = +(UA.match(/Firefox\/(\d+)/) || [0, 0])[1];
const BITMAPS = typeof createImageBitmap === 'function' && !(SAFARI && SAFARI < 17) && !(FIREFOX && FIREFOX < 98);

async function loadTexture(url) {
  let t;
  if (BITMAPS) {
    const res = await fetchRetry(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const bmp = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    t = new THREE.Texture(bmp);
    t.flipY = false;
    t.needsUpdate = true;
  } else {
    t = await new THREE.TextureLoader().loadAsync(url.href);
  }
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = THREE.RepeatWrapping;   // (a back photo is drawn flipped, with a repeat of -1)
  return t;
}

const metas = new Map();   // photo -> its asset description (small, kept)

const settled = (p) => p.then((value) => ({ status: 'fulfilled', value }), (reason) => ({ status: 'rejected', reason }));
const drop = (r) => { if (r.status === 'fulfilled') disposeGarment({ front: r.value, back: r.value }); };

// One garment's outline and textures, loaded fresh for each garment on the rail (each owns and
// disposes its textures). An asset without a back photo shows its front on the back panel too.
// Its pictures start loading alongside its description when the catalog names them, not after it:
// one round trip less (a third of a second where the files come from far away).
export async function loadGarment(photo) {
  if (!metas.has(photo)) {
    metas.set(photo, getJSON(new URL(`${photo}.json`, GARMENTS)).catch((e) => { metas.delete(photo); throw e; }));
  }
  const early = new Map((pictures.get(photo) || []).map((f) => [f, settled(loadTexture(new URL(f, GARMENTS)))]));
  let meta;
  try {
    meta = await metas.get(photo);
  } catch (e) {
    for (const p of early.values()) p.then(drop);
    throw e;
  }
  const files = meta.back ? [meta.front, meta.back] : [meta.front];
  const got = await Promise.all(files.map((f) => early.get(f) || settled(loadTexture(new URL(f, GARMENTS)))));
  for (const [f, p] of early) if (!files.includes(f)) p.then(drop);   // (named by an older catalog)
  const bad = got.find((r) => r.status === 'rejected');
  if (bad) {
    for (const r of got) drop(r);
    throw bad.reason;
  }
  const front = got[0].value;
  let back = got[1] && got[1].value;
  // both panels are cut to one outline, so the back takes its picture the same way round as the
  // front: mirrored, its edge never lay on the front's, and slivers of it showed along the seams
  if (back) { back.repeat.x = -1; back.offset.x = 1; }   // (a back photo is stored as seen from behind)
  else back = front;
  return { meta, front, back };
}

// Once the GPU holds the textures (renderer.initTexture), their decoded ImageBitmaps can go.
export function freeDecoded(a) {
  for (const t of [a.front, a.back]) if (t.image && typeof t.image.close === 'function') t.image.close();
}

export function disposeGarment(a) {
  for (const t of new Set([a.front, a.back])) t.dispose();
  freeDecoded(a);
}

// ---------------------------------------------------------------- geometry ---
function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function nearestEdge(poly, x, y) {
  let bd = Infinity, bx = 0, by = 0, be = 0;     // squared distances: this runs for every grid point
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ax = a[0], ay = a[1], dx = b[0] - ax, dy = b[1] - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const px = ax + dx * t, py = ay + dy * t;
    const d = (x - px) * (x - px) + (y - py) * (y - py);
    if (d < bd) { bd = d; bx = px; by = py; be = i; }
  }
  return { d: Math.sqrt(bd), x: bx, y: by, e: be };
}

const hash1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- garment ---
export class Garment {
  constructor(product, fab, h) {
    const pts = product.outline || PATTERNS[product.pattern];
    const poly = pts.map((p) => [p[0], p[1]]);
    const types = pts.map((p) => p[2]);
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    this.box = { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
    const cols = Math.ceil((maxX - minX) / h) + 1, rows = Math.ceil((maxY - minY) / h) + 1;
    const vid = new Int32Array(cols * rows).fill(-1);
    const P = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = minX + c * h, y = maxY - r * h;
        const ins = inside(poly, x, y);
        const ne = nearestEdge(poly, x, y);
        // (kept to 0.7 h outside and snapped from 0.3 h inside: together a whole grid step, so no cell
        // along the edge is left half covered; at 0.6 the mesh showed centimetre teeth along hems)
        if (!ins && ne.d > 0.7 * h) continue;
        const onEdge = !ins || ne.d < 0.3 * h;
        vid[r * cols + c] = P.length;
        P.push({ x: onEdge ? ne.x : x, y: onEdge ? ne.y : y, edge: onEdge ? types[ne.e] : null });
      }
    }
    const at = (r, c) => (r >= 0 && c >= 0 && r < rows && c < cols ? vid[r * cols + c] : -1);
    const midIn = (a, b) => inside(poly, (P[a].x + P[b].x) / 2, (P[a].y + P[b].y) / 2);

    // triangles, kept only where they lie inside the outline (no webbing between the legs)
    const tris = [];
    const tri = (a, b, c) => {
      const cx = (P[a].x + P[b].x + P[c].x) / 3, cy = (P[a].y + P[b].y + P[c].y) / 3;
      if (inside(poly, cx, cy) || nearestEdge(poly, cx, cy).d < 0.3 * h) tris.push(a, b, c);
    };
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = at(r, c), b = at(r, c + 1), d = at(r + 1, c), e = at(r + 1, c + 1);
        const n = (a >= 0) + (b >= 0) + (d >= 0) + (e >= 0);
        if (n === 4) { tri(a, d, b); tri(b, d, e); }
        else if (n === 3) {
          if (a < 0) tri(b, d, e);
          else if (b < 0) tri(a, d, e);
          else if (d < 0) tri(a, e, b);
          else tri(a, d, b);
        }
      }
    }

    // two panels: seam points are shared, everything else has a front and a back particle
    const shared = (p) => p.edge === 'seam' || p.edge === 'shoulder';
    const F = new Int32Array(P.length), B = new Int32Array(P.length);
    const pos = [], uv = [], from = [];
    const gap = fab.gap;
    P.forEach((p, v) => {
      F[v] = from.length;
      from.push(v);
      pos.push(p.x, p.y, shared(p) ? 0 : gap / 2);
    });
    P.forEach((p, v) => {
      if (shared(p)) { B[v] = F[v]; return; }
      B[v] = from.length;
      from.push(v);
      pos.push(p.x, p.y, -gap / 2);
    });
    const n = (this.n = from.length);
    // where the photo lies on the pattern: the outline's own box, or the texture's (it has a clear
    // border, and the outline runs a little outside the photo's edge, so that edge is the silhouette)
    const [tx, ty, tw, th] = product.tex || [minX, minY, this.box.w, this.box.h];
    this.tex = [tx, ty, tw, th];
    for (let i = 0; i < n; i++) {
      const p = P[from[i]];
      uv.push((p.x - tx) / tw, (p.y - ty) / th);
    }
    this.flat = Float32Array.from(pos);   // the pattern laid flat (rest shape), top at y = 0
    this.uv = Float32Array.from(uv);
    this.from = from;
    this.P = P;
    const front = tris.map((v) => F[v]);
    const back = [];
    for (let k = 0; k < tris.length; k += 3) back.push(B[tris[k]], B[tris[k + 2]], B[tris[k + 1]]);
    this.index = front.concat(back);
    this.frontCount = front.length;
    // as drawn, a seam point is two vertices, one for each panel, so each side keeps its own normal
    // there (one normal for both was the mean of a front and a back face: it pointed sideways, and
    // the cloth beside every seam caught the light as a pale broken line). twin: the particle each
    // extra vertex follows
    const twin = [], D = B.slice();
    P.forEach((p, v) => { if (shared(p)) { D[v] = n + twin.length; twin.push(F[v]); } });
    const drawn = front.slice();
    for (let k = 0; k < tris.length; k += 3) drawn.push(D[tris[k]], D[tris[k + 2]], D[tris[k + 1]]);
    for (const i of twin) uv.push(uv[i * 2], uv[i * 2 + 1]);
    this.twin = Int32Array.from(twin);
    this.drawIndex = drawn;
    this.drawUv = Float32Array.from(uv);
    // ...and a border point is shaded as the cloth beside it (rim: [vertex, the inner vertex whose normal
    // it takes] pairs). Its own normal comes from the one or two odd triangles the outline leaves it and
    // swings from point to point: a lamp from the side drew a zigzag down every sleeve and seam.
    const inner = [], rim = [];
    P.forEach((p, v) => { if (!p.edge) inner.push(v); });
    P.forEach((p, v) => {
      if (!p.edge) return;
      let best = -1, bd = (2.5 * h) ** 2;         // (a strap has no inside: it keeps its own)
      for (const u of inner) {
        const d = (P[u].x - p.x) ** 2 + (P[u].y - p.y) ** 2;
        if (d < bd) { bd = d; best = u; }
      }
      if (best >= 0) rim.push(F[v], F[best], D[v], B[best]);
    });
    this.rim = Int32Array.from(rim);

    // links inside each panel: stretch, shear, bend
    const links = [], shears = [], bends = [];
    const link = (list, a, b) => {
      if (a < 0 || b < 0 || !midIn(a, b)) return;
      list.push(F[a], F[b]);
      if (!(F[a] === B[a] && F[b] === B[b])) list.push(B[a], B[b]);
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = at(r, c);
        if (a < 0) continue;
        link(links, a, at(r, c + 1));
        link(links, a, at(r + 1, c));
        link(shears, a, at(r + 1, c + 1));
        link(shears, a, at(r + 1, c - 1));
        link(bends, a, at(r, c + 2));
        link(bends, a, at(r + 2, c));
      }
    }
    const lens = (arr) => {
      const L = new Float32Array(arr.length / 2);
      for (let k = 0; k < L.length; k++) {
        const a = arr[2 * k] * 3, b = arr[2 * k + 1] * 3;
        const dx = this.flat[a] - this.flat[b], dy = this.flat[a + 1] - this.flat[b + 1];
        L[k] = Math.sqrt(dx * dx + dy * dy);
      }
      return L;
    };
    this.links = Int32Array.from(links);
    this.linkLen = lens(links);
    this.shears = Int32Array.from(shears);
    this.shearLen = lens(shears);
    this.bends = Int32Array.from(bends);
    this.bendLen = lens(bends);

    // front/back pairs keep a little air between them so the panels never pass through each other
    const pairs = [];
    P.forEach((p, v) => { if (F[v] !== B[v]) pairs.push(F[v], B[v]); });
    this.pairs = Int32Array.from(pairs);
    this.gap = gap;
    this.back = -Infinity;   // a wall behind (z): the cloth does not go through it

    // what the hanger holds
    this.inv = new Float32Array(n).fill(1);
    this.clipX = clipPoints(pts);
    this.clips = clipPlaces(pts, product.hold, this.clipX);   // for a clip hanger on any garment
    const hold = HOLD[product.hold] || HOLD.shoulders;
    this.pins = [];
    const pin = (v) => { for (const i of new Set([F[v], B[v]])) { this.pins.push(i); this.inv[i] = 0; } };
    P.forEach((p, v) => { if (hold(p, this)) pin(v); });
    if (!this.pins.length) {
      // an outline whose edges the hold does not find (a garment traced without shoulders or waistband):
      // hang it by its topmost points instead of letting it fall
      const top = Math.max(...P.map((p) => p.y));
      P.forEach((p, v) => { if (p.y > top - 0.012 && Math.abs(p.x) <= 0.2) pin(v); });
      if (!this.pins.length) P.forEach((p, v) => { if (p.y > top - 0.012) pin(v); });
    }
    // A halter hangs from its neck alone and, long and heavy, gathers there into a rope: its bodice is
    // held too, at the top of each side seam (under the arm), so it hangs flat like the rest
    if (product.hold === 'straps' && this.pins.length) {
      let span = 0;
      for (const i of this.pins) span = Math.max(span, Math.abs(pos[i * 3]));
      if (span < 0.09) {
        const corner = [-1, 1].map((sd) => {
          let best = null;
          for (const p of P) if (p.edge === 'seam' && p.x * sd > 0.02 && (!best || p.y > best.y)) best = p;
          return best;
        });
        if (corner[0] && corner[1]) {
          P.forEach((p, v) => { if (p.edge && corner.some((c) => Math.hypot(p.x - c.x, p.y - c.y) < 0.03)) pin(v); });
        }
      }
    }
    // long-range attachments: nothing drifts farther from its nearest held point than the pattern allows
    this.lraPin = new Int32Array(n);
    this.lraLen = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let best = this.pins[0], bd = Infinity;
      for (const q of this.pins) {
        const dx = this.flat[i * 3] - this.flat[q * 3], dy = this.flat[i * 3 + 1] - this.flat[q * 3 + 1];
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < bd) { bd = d; best = q; }
      }
      this.lraPin[i] = best;
      this.lraLen[i] = bd * 1.03;
    }
    this.near = new Uint8Array(n);       // points close to the top: they may not ride up over the hanger
    for (let i = 0; i < n; i++) this.near[i] = this.flat[i * 3 + 1] > -0.1 ? 1 : 0;

    this.pos = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    this.pinned = true;
    this.reset(0);
  }

  reset(lift) {
    this.lift = lift;
    this.slide = 0;      // how far along the rail it still has to slide into place (rack.js)
    for (let i = 0; i < this.n; i++) {
      const k = i * 3;
      this.pos[k] = this.flat[k];
      this.pos[k + 1] = this.flat[k + 1] + TOP_Y + lift;
      this.pos[k + 2] = this.flat[k + 2] + (this.inv[i] ? (hash1(i) - 0.5) * 0.004 : 0);
    }
    this.prev.set(this.pos);
  }

  release() { this.pinned = false; this.inv.fill(1); }

  solve(set, len, k) {
    const p = this.pos, inv = this.inv;
    for (let q = 0; q < len.length; q++) {
      const ia = set[2 * q], ib = set[2 * q + 1];
      const wa = inv[ia], wb = inv[ib], ws = wa + wb;
      if (ws === 0) continue;
      const a = ia * 3, b = ib * 3;
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-9) continue;
      const f = (d - len[q]) / d * k / ws;
      p[a] += dx * f * wa; p[a + 1] += dy * f * wa; p[a + 2] += dz * f * wa;
      p[b] -= dx * f * wb; p[b + 1] -= dy * f * wb; p[b + 2] -= dz * f * wb;
    }
  }

  step(dt, fab, t, wind, gust, normals, grab, extraGravity) {
    const p = this.pos, pr = this.prev, inv = this.inv;
    const g = -9.8 * fab.gravity * extraGravity, dt2 = dt * dt;
    for (let i = 0; i < this.n; i++) {
      if (!inv[i]) continue;
      const k = i * 3;
      const x = p[k], y = p[k + 1], z = p[k + 2];
      const vx = (x - pr[k]) / dt, vy = (y - pr[k + 1]) / dt, vz = (z - pr[k + 2]) / dt;
      let wx = wind * 0.3 * Math.sin(t * 0.6 + y * 1.4);
      let wy = 0;
      let wz = wind * (0.25 + 0.9 * Math.sin(t * 0.9 + x * 2.3) * Math.sin(t * 0.37 + y * 1.3));
      if (gust.s > 0.001) {
        const gx = x - gust.x, gy = y - gust.y, gd = Math.sqrt(gx * gx + gy * gy);
        if (gd < gust.r) {
          const fo = (1 - gd / gust.r) ** 2 * gust.s;
          wx += gust.vx * fo; wy += gust.vy * fo; wz += gust.vz * fo;
        }
      }
      const nx = normals[k], ny = normals[k + 1], nz = normals[k + 2];
      const rel = (wx - vx) * nx + (wy - vy) * ny + (wz - vz) * nz;
      pr[k] = x; pr[k + 1] = y; pr[k + 2] = z;
      p[k] = x + vx * dt * fab.damping + nx * rel * fab.aero * dt2;
      p[k + 1] = y + vy * dt * fab.damping + (g + ny * rel * fab.aero) * dt2;
      p[k + 2] = Math.max(this.back, z + vz * dt * fab.damping + nz * rel * fab.aero * dt2);
    }
    const minGap = this.gap * 0.8;
    const top = TOP_Y + this.lift + 0.004;
    for (let it = 0; it < 5; it++) {
      this.solve(this.links, this.linkLen, 1);
      this.solve(this.shears, this.shearLen, fab.bias);
      this.solve(this.bends, this.bendLen, fab.bend);
      const pairs = this.pairs;
      for (let q = 0; q < pairs.length; q += 2) {
        const a = pairs[q] * 3, b = pairs[q + 1] * 3;
        const wa = inv[pairs[q]], wb = inv[pairs[q + 1]], ws = wa + wb;
        if (!ws) continue;
        // the front panel stays in front of the back panel (depth order, not just distance:
        // a front panel that sagged behind would otherwise be held there)
        const dz = p[a + 2] - p[b + 2];
        if (dz < minGap) {
          const s = (minGap - dz) / ws;
          p[a + 2] += s * wa;
          p[b + 2] -= s * wb;
        }
        // ...and the two stay in register: a point of the back does not slide out from behind its twin
        // on the front by more than SLIP (at an open cuff the back of a sleeve swung clear of the front
        // and showed its inside as a grey patch beside it)
        const dx = p[a] - p[b], dy = p[a + 1] - p[b + 1], d2 = dx * dx + dy * dy;
        if (d2 > SLIP * SLIP) {
          const k = (1 - SLIP / Math.sqrt(d2)) / ws;
          p[a] -= dx * k * wa; p[a + 1] -= dy * k * wa;
          p[b] += dx * k * wb; p[b + 1] += dy * k * wb;
        }
      }
      if (this.pinned) {
        for (let i = 0; i < this.n; i++) {
          if (!inv[i]) continue;
          const k = i * 3, q = this.lraPin[i] * 3;
          const ax = this.flat[q] + this.slide, ay = this.flat[q + 1] + TOP_Y + this.lift, az = this.flat[q + 2];
          const dx = p[k] - ax, dy = p[k + 1] - ay, dz = p[k + 2] - az;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d > this.lraLen[i]) {
            const s = this.lraLen[i] / d;
            p[k] = ax + dx * s; p[k + 1] = ay + dy * s; p[k + 2] = az + dz * s;
          }
          if (this.near[i] && p[k + 1] > top) p[k + 1] = top;
        }
      }
      if (grab) {
        const k = grab.i * 3;
        p[k] += (grab.tx - p[k]) * 0.5; p[k + 1] += (grab.ty - p[k + 1]) * 0.5; p[k + 2] += (grab.tz - p[k + 2]) * 0.5;
      }
      if (this.pinned) {
        for (const i of this.pins) {
          const k = i * 3;
          p[k] = this.flat[k] + this.slide; p[k + 1] = this.flat[k + 1] + TOP_Y + this.lift; p[k + 2] = this.flat[k + 2];
        }
      }
    }
  }
}

// ------------------------------------------------------------ fabric paint ---
// Paint the flat pattern: base cloth on the back panel, plus any print on the front.
export function paintGarment(product, g) {
  const { minX, maxY, w, h } = g.box;
  const W = 1024, H = Math.min(2048, Math.round(1024 * h / w));
  const sx = W / w, sy = H / h;
  const X = (x) => (x - minX) * sx, Y = (y) => (maxY - y) * sy;
  const pt = product.paint;
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const base = make();
  const ctx = base.getContext('2d');

  if (pt.kind === 'solid') {
    ctx.fillStyle = pt.base;
    ctx.fillRect(0, 0, W, H);
    for (let k = 0; k < 2400 * (pt.speckle || 0); k++) {     // cotton slub flecks
      ctx.fillStyle = hash1(k) > 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(60,50,40,.07)';
      ctx.fillRect(hash1(k * 3.1) * W, hash1(k * 7.7) * H, 1 + hash1(k * 1.3) * 4, 1);
    }
  } else if (pt.kind === 'stripes') {
    ctx.fillStyle = pt.b;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = pt.a;
    for (let y = 0.03; y < h; y += pt.aw + pt.bw) ctx.fillRect(0, y * sy, W, pt.aw * sy);
  } else if (pt.kind === 'gingham') {
    const s = pt.size;
    for (let i = 0; i * s < w; i++) {
      for (let j = 0; j * s < h; j++) {
        const a = i % 2 === 0, b = j % 2 === 0;
        ctx.fillStyle = a && b ? pt.full : a || b ? pt.mid : pt.white;
        ctx.fillRect(i * s * sx, j * s * sy, s * sx + 1, s * sy + 1);
      }
    }
  } else if (pt.kind === 'track') {
    ctx.fillStyle = pt.base;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = pt.rib;                                    // waistband and cuffs, ribbed
    ctx.fillRect(0, 0, W, 0.045 * sy);
    ctx.fillRect(0, Y(-0.93), W, H - Y(-0.93));
    ctx.strokeStyle = 'rgba(0,0,0,.25)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 3) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 0.045 * sy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, Y(-0.93)); ctx.lineTo(x, H); ctx.stroke();
    }
    // two stripes down each outseam (offset inward from the side seam)
    const sides = [[[-0.2, 0], [-0.255, -0.22], [-0.19, -0.93]], [[0.2, 0], [0.255, -0.22], [0.19, -0.93]]];
    ctx.strokeStyle = pt.stripe;
    ctx.lineCap = 'butt';
    ctx.lineWidth = 0.009 * sx;
    for (const side of sides) {
      const inward = Math.sign(side[0][0]) * -1;
      for (const off of [0.016, 0.034]) {
        ctx.beginPath();
        side.forEach(([x, y], k) => {
          const px = X(x + inward * off), py = Y(y) + (k === 0 ? 0.045 * sy : 0);
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
    }
  }

  // finishing: a turned hem and a stitch line along open edges (hems, neck, cuffs, waist),
  // and seam stitching along sewn edges
  const outline = PATTERNS[product.pattern];
  const poly = outline.map((p) => [p[0], p[1]]);
  const stitch = [0.004 * sx, 0.003 * sx];
  for (let i = 0; i < outline.length; i++) {
    const [ax, ay, type] = outline[i], [bx, by] = outline[(i + 1) % outline.length];
    let nx = -(by - ay), ny = bx - ax;
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    if (!inside(poly, (ax + bx) / 2 + nx * 0.01, (ay + by) / 2 + ny * 0.01)) { nx = -nx; ny = -ny; }
    const line = (off) => {
      ctx.beginPath();
      ctx.moveTo(X(ax + nx * off), Y(ay + ny * off));
      ctx.lineTo(X(bx + nx * off), Y(by + ny * off));
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    if (type === 'open' || type === 'waist') {
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(20,14,8,.11)';
      ctx.lineWidth = 0.03 * sx;
      line(0);
      ctx.strokeStyle = 'rgba(20,14,8,.34)';
      ctx.lineWidth = Math.max(1.2, 0.0013 * sx);
      ctx.setLineDash(stitch);
      line(0.011);
    } else {
      ctx.strokeStyle = 'rgba(20,14,8,.24)';
      ctx.lineWidth = Math.max(1.2, 0.0013 * sx);
      ctx.setLineDash(stitch);
      line(0.006);
    }
    ctx.setLineDash([]);
  }

  let front = base;
  if (pt.print === 'chest') {
    front = make();
    const f = front.getContext('2d');
    f.drawImage(base, 0, 0);
    f.fillStyle = '#26221e';
    f.textAlign = 'center';
    f.textBaseline = 'alphabetic';
    f.font = `500 ${Math.round(0.036 * sy)}px Fraunces, Georgia, serif`;
    f.fillText('Cloth Room', X(0), Y(-0.17));
    f.font = `500 ${Math.round(0.0105 * sy)}px "IBM Plex Mono", Consolas, monospace`;
    f.fillText('HEAVY COTTON · 240 GSM', X(0), Y(-0.195));
  }
  return { base, front };
}

// knit (jersey, tricot), twill (denim, chino), rib (corduroy wales) or plain-woven tile, as a height
// field turned into normals
export function surfaceNormal(kind) {
  const n = 8, px = 16, S = n * px;
  const hgt = new Float32Array(S * S);
  const seg = (x, y, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - dx * t, y - ay - dy * t);
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const fx = (x % px + 0.5) / px, fy = (y % px + 0.5) / px;
      let v;
      if (kind === 'knit') {     // each stitch is a V of two raised legs
        const d = Math.min(seg(fx, fy, 0.12, 0.02, 0.5, 0.98), seg(fx, fy, 0.88, 0.02, 0.5, 0.98));
        v = Math.pow(Math.max(0, 1 - d / 0.2), 1.4);
      } else if (kind === 'twill') {   // diagonal ribs, one per thread
        v = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * (x + y) / px), 0.8);
      } else if (kind === 'rib') {     // corduroy: rounded wales running down the garment
        v = Math.pow(Math.sin(Math.PI * fx), 0.6);
      } else {                   // plain weave: threads alternately over and under
        const up = ((Math.floor(x / px) + Math.floor(y / px)) % 2) === 0;
        v = Math.pow(up ? Math.sin(Math.PI * fx) : Math.sin(Math.PI * fy), 0.7);
      }
      hgt[y * S + x] = v;
    }
  }
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(S, S);
  const at = (x, y) => hgt[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 2, dy = (at(x, y + 1) - at(x, y - 1)) * 2;
      const l = Math.hypot(dx, dy, 1), o = (y * S + x) * 4;
      img.data[o] = (-dx / l * 0.5 + 0.5) * 255;
      img.data[o + 1] = (dy / l * 0.5 + 0.5) * 255;
      img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// ------------------------------------------------------------------ studio ---
export function studioEnvironment(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(12, 7, 12), new THREE.MeshBasicMaterial({ color: 0x4a443e, side: THREE.BackSide })));
  const panel = (w, h, color, gain, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0.5, 0);
    s.add(m);
  };
  panel(4.5, 3, 0xfff1de, 5, [-3.5, 2.6, 3.5]);
  panel(3, 4, 0xe6edff, 1.8, [4.5, 1.2, -0.5]);
  panel(9, 1.2, 0xffffff, 1.4, [0, 3.4, 0]);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(s, 0.04).texture;
  pm.dispose();
  return env;
}

function wallTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const g = cv.getContext('2d');
  const r = g.createRadialGradient(230, 190, 40, 256, 256, 420);
  r.addColorStop(0, '#efe8de');
  r.addColorStop(0.55, '#ddd4c7');
  r.addColorStop(1, '#bcb1a3');
  g.fillStyle = r;
  g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a hanger that matches the garment: wooden for tops and dresses, a clip bar for trousers, its two
// clips where the garment is held (clipX). All hangers share one set of geometries and materials,
// so a rack can hang and drop garments without freeing any of them.
let PARTS = null;
// The hook: one wire from the bar up under the rail, round its front, over its top and down behind it.
// Its inside rests on the rail's top, so the hanger hangs from the rail and can slide along it (y0: where
// the wire leaves the bar).
function hookGeometry(y0) {
  const R = 0.022, W = 0.0035;                 // the bend's radius (to the middle of the wire) and the wire's
  const cy = RAIL_Y + RAIL_R - (R - W);        // the bend's centre, 2.5 mm under the rail's
  const pts = [[y0, 0], [TOP_Y + 0.09, 0], [cy - 0.046, 0.006], [cy - 0.025, 0.016]].map(([y, z]) => new THREE.Vector3(0, y, z));
  // in front of the rail, over it, to the tip behind it: a tip any lower peeks out under the rail from
  // the rack's low camera as a loose speck
  for (let a = -20; a <= 190; a += 10) {
    const r = a * Math.PI / 180;
    pts.push(new THREE.Vector3(0, cy + R * Math.sin(r), R * Math.cos(r)));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 72, W, 8, false);
}
function hangerParts() {
  if (PARTS) return PARTS;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.215, TOP_Y - 0.055, 0), new THREE.Vector3(-0.11, TOP_Y - 0.02, 0),
    new THREE.Vector3(0, TOP_Y + 0.008, 0), new THREE.Vector3(0.11, TOP_Y - 0.02, 0),
    new THREE.Vector3(0.215, TOP_Y - 0.055, 0),
  ]);
  PARTS = {
    wood: new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.55 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb9b3a8, metalness: 1, roughness: 0.3 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x2c2826, metalness: 0.3, roughness: 0.6 }),   // the clips: dark, matt
    hookWood: hookGeometry(TOP_Y + 0.008),     // (from inside the bar it rises from)
    hookClip: hookGeometry(TOP_Y + 0.03),
    woodBar: new THREE.TubeGeometry(curve, 40, 0.011, 10, false),
    clipBar: new THREE.CylinderGeometry(0.006, 0.006, 1, 10),
    clip: new THREE.BoxGeometry(0.034, 0.05, 0.03),
    stem: new THREE.CylinderGeometry(0.003, 0.003, 1, 8),
  };
  return PARTS;
}

// clips: where it grips, [x, y] each (or just x: the garment's top); inset: how far the garment's seen
// edge lies inside its outline (a mended garment's outline runs 1 cm outside the photo's edge)
export function makeHanger(kind, clips = [-0.15, 0.15], inset = 0) {
  const at = clips.map((c) => (Array.isArray(c) ? c : [c, 0]));
  const P = hangerParts();
  const g = new THREE.Group();
  g.add(new THREE.Mesh(kind === 'wood' ? P.hookWood : P.hookClip, P.metal));
  if (kind === 'wood') {
    const bar = new THREE.Mesh(P.woodBar, P.wood);
    bar.castShadow = true;
    g.add(bar);
  } else {
    const barY = TOP_Y + 0.03;
    const bar = new THREE.Mesh(P.clipBar, P.metal);
    bar.rotation.z = Math.PI / 2;
    bar.scale.y = Math.max(0.42, 2 * Math.max(...at.map((c) => Math.abs(c[0]))) + 0.08);
    bar.position.set(0, barY, 0);
    g.add(bar);
    for (const [x, y] of at) {
      const cy = TOP_Y + y - inset + 0.008;            // the clip, over the edge it grips
      const clip = new THREE.Mesh(P.clip, P.grip);
      clip.position.set(x, cy, 0);
      clip.castShadow = true;
      g.add(clip);
      const gap = barY - (cy + 0.025);                 // shoulders slope away from the bar: a stem down to the clip
      if (gap > 0.004) {
        const stem = new THREE.Mesh(P.stem, P.metal);
        stem.scale.y = gap;
        stem.position.set(x, cy + 0.025 + gap / 2, 0);
        g.add(stem);
      }
    }
  }
  return g;
}

// ------------------------------------------------------------------- mount ---
const COARSE = window.matchMedia('(pointer: coarse)').matches;
const CALM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const CSS = `
.cr-stage{position:relative;overflow:hidden;background:#ddd4c7;touch-action:pan-y}
.cr-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab}
.cr-stage canvas.cr-grabbing{cursor:grabbing}
.cr-tag{position:absolute;left:18px;bottom:16px;pointer-events:none;font:500 11px/1.5 "IBM Plex Mono",ui-monospace,monospace;
  letter-spacing:.14em;color:#2a241f;background:rgba(243,238,230,.82);padding:9px 12px;border-radius:4px}
.cr-tag b{display:block;font-size:13px;letter-spacing:.16em}
.cr-hint{position:absolute;right:18px;top:16px;pointer-events:none;font:500 11px/1 "IBM Plex Mono",ui-monospace,monospace;
  letter-spacing:.16em;color:#2a241f;opacity:.7;transition:opacity .6s}
`;

export function mountGarments(el, opts = {}) {
  if (!document.getElementById('cr-css')) {
    const st = document.createElement('style');
    st.id = 'cr-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  el.classList.add('cr-stage');
  const canvas = document.createElement('canvas');
  el.appendChild(canvas);
  const tag = document.createElement('div');
  tag.className = 'cr-tag';
  el.appendChild(tag);
  const hint = document.createElement('div');
  hint.className = 'cr-hint';
  hint.textContent = COARSE ? 'TAP TO MOVE IT' : 'PULL A SLEEVE · FLICK A HEM';
  el.appendChild(hint);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = !COARSE;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 0.9;
  scene.background = new THREE.Color(0xddd4c7);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  const look = new THREE.Vector3();

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 1 }));
  wall.position.set(0, 0.2, -0.7);
  wall.receiveShadow = true;
  scene.add(wall);
  const key = new THREE.DirectionalLight(0xfff0dc, 1.9);
  key.position.set(-1.3, 3.4, 5.4);
  key.castShadow = !COARSE;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 14 });
  key.shadow.normalBias = 0.03;
  key.shadow.bias = -0.0004;
  key.shadow.radius = 9;
  key.shadow.blurSamples = 8;
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7d6e, 0.55));
  const rim = new THREE.DirectionalLight(0xdfe8ff, 0.7);
  rim.position.set(3, 1.5, -2);
  scene.add(rim);

  const brass = new THREE.MeshStandardMaterial({ color: 0xb18b52, metalness: 1, roughness: 0.32 });
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.9, 24), brass);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, RAIL_Y, 0);
  scene.add(rail);
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x2d2824, roughness: 0.8 });
  for (const x of [-0.92, 0.92]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 2, 8), cordMat);
    cord.position.set(x, RAIL_Y + 1, 0);
    scene.add(cord);
  }

  const normalTiles = new Map();
  const texCache = new Map();
  function texturesFor(key, g) {
    if (!texCache.has(key)) {
      const p = PRODUCTS[key], fab = FABRICS[p.fabric];
      const { base, front } = paintGarment(p, g);
      const mk = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t; };
      if (!normalTiles.has(fab.weave)) normalTiles.set(fab.weave, surfaceNormal(fab.weave));
      const nrm = new THREE.CanvasTexture(normalTiles.get(fab.weave));
      nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping;
      nrm.repeat.set(g.box.w / (fab.stitch * 8), g.box.h / (fab.stitch * 8));
      nrm.anisotropy = maxAniso;
      texCache.set(key, { back: mk(base), front: front === base ? null : mk(front), nrm });
    }
    const t = texCache.get(key);
    return { back: t.back, front: t.front || t.back, nrm: t.nrm };
  }

  let garment = null, mesh = null, hanger = null, product = null, fabric = null;
  function build(key, lift) {
    product = PRODUCTS[key];
    fabric = FABRICS[product.fabric];
    garment = new Garment(product, fabric, COARSE ? 0.03 : 0.022);
    garment.reset(lift);
    if (mesh) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      for (const m of mesh.material) m.dispose();
    }
    if (hanger) scene.remove(hanger);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(garment.n * 3), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(garment.uv, 2));
    geo.setIndex(garment.index);
    geo.addGroup(0, garment.frontCount, 0);
    geo.addGroup(garment.frontCount, garment.index.length - garment.frontCount, 1);
    const t = texturesFor(key, garment);
    const mat = (map) => new THREE.MeshPhysicalMaterial({
      map, normalMap: t.nrm, normalScale: new THREE.Vector2(fabric.normal, fabric.normal),
      roughness: fabric.roughness, sheen: fabric.sheen, sheenRoughness: fabric.sheenRoughness,
      sheenColor: new THREE.Color(0xffffff), anisotropy: fabric.aniso, side: THREE.DoubleSide,
    });
    mesh = new THREE.Mesh(geo, [mat(t.front), mat(t.back)]);
    mesh.castShadow = mesh.receiveShadow = !COARSE;
    scene.add(mesh);
    hanger = makeHanger(product.hanger, garment.clipX);
    hanger.position.y = lift;
    scene.add(hanger);
    sync();
    tag.innerHTML = `<b>${product.name}</b>${product.tag.replace(product.name + ' · ', '')}`;
    el.dispatchEvent(new CustomEvent('garment', { detail: key, bubbles: true }));
  }
  function sync() {
    const attr = mesh.geometry.attributes.position;
    attr.array.set(garment.pos);
    attr.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
  }

  // ---------------------------------------------------------- switching ---
  let current = null;
  let target = opts.product && PRODUCTS[opts.product] ? opts.product : 'heavy-tee';
  let dropUntil = 0;
  function setProduct(key) {
    if (!PRODUCTS[key] || key === target) return;
    target = key;
    if (CALM || !garment) { build(key, 0); current = key; return; }
    garment.release();
    grab = null;
    dropUntil = performance.now() + 520;
  }

  // ------------------------------------------------------------- input ---
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane();
  const hit = new THREE.Vector3();
  let grab = null, last = null;
  const gust = { x: 0, y: 0, r: 0.45, vx: 0, vy: 0, vz: 0, s: 0 };
  const setNdc = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  const toWorld = (e) => { setNdc(e); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null; };
  const hideHint = () => { hint.style.opacity = '0'; };

  canvas.addEventListener('pointerdown', (e) => {
    if (!garment || !garment.pinned) return;
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObject(mesh);
    if (!hits.length) return;
    hideHint();
    const h0 = hits[0], f = h0.face;
    let i = f.a, bd = Infinity;
    for (const v of [f.a, f.b, f.c]) {
      const d = Math.hypot(garment.pos[v * 3] - h0.point.x, garment.pos[v * 3 + 1] - h0.point.y, garment.pos[v * 3 + 2] - h0.point.z);
      if (d < bd) { bd = d; i = v; }
    }
    if (e.pointerType === 'touch') {
      gust.x = h0.point.x; gust.y = h0.point.y; gust.vx = 0; gust.vy = 0.6; gust.vz = -3.2; gust.s = 1;
      return;
    }
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), h0.point);
    grab = { i, tx: h0.point.x, ty: h0.point.y, tz: h0.point.z, vx: 0, vy: 0, vz: 0, t: performance.now() };
    if (garment.inv[i]) garment.inv[i] = 0; else grab.pinnedAlready = true;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('cr-grabbing');
  });
  canvas.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (grab) {
      const p = toWorld(e);
      if (!p) return;
      const dt = Math.max((now - grab.t) / 1000, 1 / 240);
      grab.vx = (p.x - grab.tx) / dt; grab.vy = (p.y - grab.ty) / dt; grab.vz = (p.z - grab.tz) / dt;
      grab.tx = p.x; grab.ty = p.y; grab.tz = p.z; grab.t = now;
      return;
    }
    if (e.pointerType === 'touch') return;
    plane.set(new THREE.Vector3(0, 0, 1), 0);
    const p = toWorld(e);
    if (p && last) {
      const dt = Math.max((now - last.t) / 1000, 1 / 240);
      const vx = (p.x - last.x) / dt, vy = (p.y - last.y) / dt, sp = Math.hypot(vx, vy);
      if (sp > 0.4) {
        gust.x = p.x; gust.y = p.y;
        gust.vx = vx * 0.35; gust.vy = vy * 0.35; gust.vz = -Math.min(sp, 6) * 0.45;
        gust.s = Math.min(1, gust.s + 0.25);
      }
    }
    if (p) last = { x: p.x, y: p.y, t: now };
  });
  const letGo = () => {
    if (!grab) return;
    if (!grab.pinnedAlready && garment.pinned) {
      const k = grab.i * 3, dt = 1 / 120;
      garment.inv[grab.i] = 1;
      garment.prev[k] = garment.pos[k] - grab.vx * dt * 0.6;
      garment.prev[k + 1] = garment.pos[k + 1] - grab.vy * dt * 0.6;
      garment.prev[k + 2] = garment.pos[k + 2] - grab.vz * dt * 0.6;
    }
    grab = null;
    canvas.classList.remove('cr-grabbing');
  };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);

  // ----------------------------------------------- headings drive the rail ---
  const names = Object.entries(PRODUCTS).map(([k, p]) => [p.name, k]);
  const heads = [...document.querySelectorAll('h1,h2,h3,h4')]
    .filter((h) => !el.contains(h))
    .map((h) => [h, names.find(([n]) => h.textContent.trim().toUpperCase().startsWith(n))])
    .filter(([, m]) => m)
    .map(([h, [, k]]) => [h, k]);
  const first = target;
  let scrollPick = null;
  function pickByScroll() {
    const r = el.getBoundingClientRect();
    const stacked = r.width > window.innerWidth * 0.8 && r.bottom < window.innerHeight * 0.75;
    const line = (stacked ? (r.bottom + window.innerHeight) / 2 : window.innerHeight / 2) + 4;
    let pick = first;
    for (const [h, k] of heads) {
      const hr = h.getBoundingClientRect();
      if (hr.top + hr.height / 2 <= line) pick = k;
    }
    if (pick !== scrollPick) { scrollPick = pick; setProduct(pick); }
  }
  let queued = false;
  window.addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; pickByScroll(); });
  }, { passive: true });

  // ------------------------------------------------------------- frame ---
  let scale = Math.min(window.devicePixelRatio || 1, COARSE ? 1.5 : 2);
  const fov = 30;
  function resize() {
    renderer.setPixelRatio(scale);
    renderer.setSize(el.clientWidth, el.clientHeight, false);
    camera.aspect = el.clientWidth / Math.max(el.clientHeight, 1);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(el);
  resize();
  let visible = true;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(el);
  const sway = new THREE.Vector2(), swayGoal = new THREE.Vector2();
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    swayGoal.set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
  });

  const frame = { h: 1.6, y: 0.4 };
  let acc = 0, lastNow = performance.now(), t = 0, slow = 0, frames = 0;
  const STEP = 1 / 120;
  function tick(now) {
    requestAnimationFrame(tick);
    if (!visible) { lastNow = now; return; }
    frames++;
    const dt = Math.min(Math.max((now - lastNow) / 1000, 0), 1 / 20);
    lastNow = now;
    if (current === null) { build(target, 0.3); current = target; }
    if (dropUntil && now >= dropUntil) { dropUntil = 0; build(target, 0.4); current = target; }

    if (garment.lift > 0.0005) garment.lift *= Math.exp(-dt * 6.5);
    else garment.lift = 0;
    hanger.position.y = garment.pinned ? garment.lift : hanger.position.y - dt * 2.5;

    acc += dt;
    let steps = 0;
    const normals = mesh.geometry.attributes.normal.array;
    while (acc >= STEP && steps < 4) {
      t += STEP;
      gust.s *= Math.exp(-STEP * 4.5);
      garment.step(STEP, fabric, t, CALM ? 0 : 1, gust, normals, grab, dropUntil ? 2.2 : 1);
      acc -= STEP;
      steps++;
    }
    if (steps === 4) acc = 0;
    sync();

    // frame each garment like a product shot: rail at the top, the whole piece, some floor
    const viewH = Math.max(garment.box.h + 0.62, 1.35);
    frame.h += (viewH - frame.h) * (1 - Math.exp(-dt * 2.5));
    frame.y += ((RAIL_Y + 0.12) - frame.h / 2 - frame.y) * (1 - Math.exp(-dt * 2.5));
    sway.lerp(swayGoal, 1 - Math.exp(-dt * 3));
    const tanH = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const d = Math.max((frame.h / 2) / tanH, (1.0 / 2) / tanH / camera.aspect);
    look.set(0, frame.y, 0);
    camera.position.set(sway.x * 0.3, frame.y + 0.05 - sway.y * 0.18, d);
    camera.lookAt(look);

    slow = dt > 0.026 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 50 && scale > 0.75) { scale *= 0.85; slow = 0; resize(); }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);
  requestAnimationFrame(pickByScroll);

  const api = {
    setProduct,
    get product() { return current; },
    stats() {
      let zmin = Infinity, zmax = -Infinity, vmax = 0;
      for (let i = 0; i < garment.n; i++) {
        const k = i * 3, z = garment.pos[k + 2];
        zmin = Math.min(zmin, z); zmax = Math.max(zmax, z);
        if (!garment.inv[i]) continue;
        vmax = Math.max(vmax, Math.hypot(garment.pos[k] - garment.prev[k], garment.pos[k + 1] - garment.prev[k + 1], z - garment.prev[k + 2]) * 120);
      }
      return { particles: garment.n, zRange: +(zmax - zmin).toFixed(3), maxSpeed: +vmax.toFixed(2), frames };
    },
  };
  el.garments = api;
  return api;
}

// Squarespace's editor shows the site inside a frame; stay out of it so editing keeps working.
if (window.top === window.self) {
  for (const el of document.querySelectorAll('[data-garment]')) {
    window.clothRoom = mountGarments(el, { product: el.dataset.product });
  }
}
