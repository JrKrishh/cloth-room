// Add to bag. The garment in focus comes off its hanger and is folded the way a shop folds it:
// sides to the back (trousers and skirts: one half behind the other), then up in halves, thirds or
// quarters. A paper shopping bag is lifted into view at the lower right, the folded piece is set
// upright in it, and the bag goes down out of view again while the rail is hung with a fresh one.
// Folded pieces stand in a row inside the bag (the last five); each keeps a small copy of its own
// fabric, so it stays when the rail changes category. Tissue paper stands up out of both sides.
// Checkout is a gift wrap: the bag comes to the middle as the room dims, the two sheets of tissue
// are folded over the pieces and sealed with a sticker, a paper label is stuck on its front for the
// shopper to write on (who it is for, a short note, in handwriting), a receipt of the order prints up
// beside it, and both are handed down to you.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { TOP_Y } from './garment.js';

const W = 0.36, H = 0.40, D = 0.14;                  // the bag, in metres
const HELD = new THREE.Vector3(0.27, -0.56, -1.75);  // its bottom centre in camera space when in view
const DOWN = 0.8;                                    // how far below that it waits out of view
const SLOTS = [-0.04, -0.018, 0.004, 0.026, 0.046];  // where folded pieces stand, back to front
const OFF = new THREE.Vector3(0, TOP_Y + 0.06, 0.28);   // off the hanger: lifted and brought forward
const FLATTEN = 0.08;                                // fabric layers lie this close (of the cloth's panel gap)
const T = { unhook: 0.5, fold: 0.3, gap: 0.05, fly: 0.6, drop: 0.26, rise: 0.5, lower: 0.5, linger: 1.3 };
// checkout, in seconds from the click: [start, end] of each part
// (the wrap waits at the end of 'lean' while the shopper writes on the label)
const CO = { present: [0, 0.9], left: [0.8, 1.45], right: [1.3, 1.95], seal: [2.05, 2.55], label: [2.55, 2.95], lean: [2.95, 3.6],
  back: [3.6, 4.2], print: [4.0, 5.6], away: [6.3, 7.1] };
const WRAP = new THREE.Vector3(-0.05, -0.25, -1.42);     // the bag's bottom centre while it is wrapped (camera space)
const WRAP_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55, -0.18, 0, 'YXZ'));   // its top toward you
const WRAP_LIGHT = new THREE.Vector3(-0.6, 0.35, -0.55);                                   // its own light, in front and to the left
const AWAY = new THREE.Vector3(0.06, -0.78, 0.5);        // then handed down to you
const RECEIPT = new THREE.Vector3(0.3, 0, -1.3);         // the receipt beside it, as deep as the bag's front (x and depth; it prints up from below)
const NARROW = { y: -0.17, rz: -1.22, rx: 0.42 };        // a portrait screen: the bag smaller and higher, the receipt in front of its corner
const RECEIPT_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.04, -0.34, 0.035));
const RW = 0.19, RPX = 440 / RW;                         // receipt width (m: larger than life, to be read) and print px per m
const LW = 0.28, LH = 0.16, LPX = 4000, LABEL_Y = 0.095; // the label: size (m), print px per m, its centre up the bag's front
// the delivery details written on it: baseline and the stretch of line each takes (label px)
const LABEL_FIELDS = [
  { name: 'NAME', hint: 'your name', y: 262, x0: 196, x1: 1074 },
  { name: 'ADDRESS', hint: 'house, street, area', y: 362, x0: 196, x1: 1074 },
  { name: 'CITY', hint: 'city', y: 462, x0: 196, x1: 700 },
  { name: 'PIN', hint: 'pin code', y: 462, x0: 800, x1: 1074 },
  { name: 'PHONE', hint: 'phone', y: 562, x0: 196, x1: 1074 },
];
const WRITE_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, -0.06, 0, 'YXZ'));   // leaning in to write: the label square to you
const WRITE_LIGHT = new THREE.Vector3(-0.35, 0.3, -0.35);
const HAND = 'Caveat, "Segoe Print", "Bradley Hand", cursive';

const smooth = (t) => t * t * (3 - 2 * t);
const easeIn = (t) => t * t * t;
const backOut = (t) => { const c = 1.3, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const span = (t, [a, b]) => clamp01((t - a) / (b - a));
const serifFont = () => (document.fonts && document.fonts.check('400 60px Fraunces') ? 'Fraunces, Georgia, serif' : 'Georgia, serif');
const MONO = '"IBM Plex Mono", Consolas, monospace';

// ------------------------------------------------------------------ paper ---
function drawPaper(cv, logo) {
  const x = cv.getContext('2d'), w = cv.width, h = cv.height;
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f1e9db'); g.addColorStop(0.7, '#e7ddcc'); g.addColorStop(1, '#ddd2bf');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (w * h) / 90; i++) {   // fibres
    x.fillStyle = rnd() < 0.5 ? `rgba(110,90,70,${0.03 + rnd() * 0.05})` : `rgba(255,255,255,${0.05 + rnd() * 0.06})`;
    x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1);
  }
  x.fillStyle = 'rgba(80,60,40,0.07)';       // the hem folded over inside the top shows through
  x.fillRect(0, 0, w, h * 0.06);
  if (!logo) return;
  const serif = document.fonts && document.fonts.check('400 60px Fraunces') ? 'Fraunces, Georgia, serif' : 'Georgia, serif';
  x.textBaseline = 'alphabetic';
  x.font = `400 ${Math.round(w * 0.105)}px ${serif}`;
  const word = 'Cloth Room', ww = x.measureText(word).width, dw = x.measureText('.').width;
  x.textAlign = 'left';
  x.fillStyle = '#2b221c';
  x.fillText(word, (w - ww - dw) / 2, h * 0.46);
  x.fillStyle = '#c9733f';
  x.fillText('.', (w - ww - dw) / 2 + ww, h * 0.46);
  x.textAlign = 'center';
  x.fillStyle = '#6e5b4b';
  x.font = `500 ${Math.round(w * 0.024)}px "IBM Plex Mono", Consolas, monospace`;
  if ('letterSpacing' in x) x.letterSpacing = `${Math.round(w * 0.012)}px`;
  x.fillText('SEE HOW IT MOVES', w / 2, h * 0.53);
  if ('letterSpacing' in x) x.letterSpacing = '0px';
  for (const s of [-1, 1]) {                  // the cord's grommets
    const cx = w / 2 + s * (0.06 / W) * w, cy = (0.03 / H) * h;
    x.fillStyle = '#3c2f25'; x.beginPath(); x.arc(cx, cy, w * 0.016, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#17110d'; x.beginPath(); x.arc(cx, cy, w * 0.009, 0, Math.PI * 2); x.fill();
  }
}

// fine paper grain as a tiling normal map
function grainNormal(size = 128) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hgt = Float32Array.from({ length: size * size }, rnd);
  const at = (x, y) => hgt[((y + size) % size) * size + ((x + size) % size)];
  const cv = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const ctx = cv.getContext('2d'), img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hx = (at(x + 1, y) - at(x - 1, y)) * 0.6, hy = (at(x, y + 1) - at(x, y - 1)) * 0.6;
      const l = Math.hypot(hx, hy, 1), k = (y * size + x) * 4;
      img.data[k] = (-hx / l * 0.5 + 0.5) * 255;
      img.data[k + 1] = (-hy / l * 0.5 + 0.5) * 255;
      img.data[k + 2] = (1 / l * 0.5 + 0.5) * 255;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 5);
  return t;
}

// a side of the bag: two panels creased inward (the gusset), deeper at the top than at the bottom
function gusset(sx) {
  const x0 = sx * W / 2;
  const P = [x0, H, D / 2, x0, 0, D / 2, sx * (W / 2 - 0.022), H, 0, sx * (W / 2 - 0.006), 0, 0, x0, H, -D / 2, x0, 0, -D / 2];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 0.5, 1, 0.5, 0, 1, 1, 1, 0], 2));
  g.setIndex(sx > 0 ? [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4] : [0, 3, 1, 0, 2, 3, 2, 5, 3, 2, 4, 5]);
  g.computeVertexNormals();
  return g;
}

// a twisted cord handle, knotted inside the wall at zs (+1 front, -1 back)
function cordGeo(zs) {
  const z = zs * D / 2, o = zs * 0.004;
  const pts = [[-0.06, H - 0.035, z - o], [-0.06, H - 0.004, z + o * 0.5], [-0.058, H + 0.06, z + o * 2],
    [-0.03, H + 0.128, z + o * 3], [0, H + 0.143, z + o * 3], [0.03, H + 0.128, z + o * 3],
    [0.058, H + 0.06, z + o * 2], [0.06, H - 0.004, z + o * 0.5], [0.06, H - 0.035, z - o]];
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, 64, 0.0034, 8);
}

// ----------------------------------------------------------------- tissue ---
// A sheet of tissue paper lines each side of the bag, its crumpled top peeking out over the rim. At
// checkout each is pulled up and folded over the pieces, the left one first, the right one over it.
// A sheet's centre line runs from down inside the bag up and out; its angle from upright (positive:
// leaning out) is blended from the peeking profile to the folded one, which rises just past the tops
// of the pieces, turns over a tight bend and lies flat across them.
const TIS = { x: 0.152, inside: 0.06, peek: 0.09, half: 0.058, rise: 0.035, bend: 0.02, nu: 18, nw: 8, N: 120 };
function makeFlap(sx, len, lift, droop, seed) {
  const { nu, nw, inside, half } = TIS, cols = nw + 1, n = (nu + 1) * cols;
  let s0 = seed;
  const rnd = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647;
  const waves = Array.from({ length: 6 }, (_, k) => ({ f: 40 + rnd() * 50 * (k + 1), a: rnd() * Math.PI, p: rnd() * 6.28, amp: 0.003 / (1 + k * 0.45) }));
  const ph = rnd() * 6.28, ph2 = rnd() * 6.28;
  const lens = Array.from({ length: cols }, (_, j) => len * (1 + 0.035 * Math.sin(5.3 * j / nw + ph) + 0.025 * Math.sin(11.7 * j / nw + ph2)));   // an uneven edge
  const sig = new Float32Array(n), crinkle = new Float32Array(n), uv = new Float32Array(n * 2), idx = [];
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nw; j++) {
      const k = i * cols + j, s = -inside + ((lens[j] + inside) * i) / nu, w = -half + (2 * half * j) / nw;
      let c = 0;
      for (const q of waves) c += q.amp * Math.sin(q.f * (s * Math.cos(q.a) + w * Math.sin(q.a)) + q.p);
      sig[k] = s;
      crinkle[k] = c * (0.6 + 0.8 * clamp01(s / len));   // more crumpled toward the edge
      uv[k * 2] = j / nw; uv[k * 2 + 1] = i / nu;
    }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nw; j++) {
    const a = i * cols + j;
    idx.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const f = { sx, len, lift, droop, geo, sig, crinkle, cl: new Float32Array((TIS.N + 1) * 3), e: -1 };
  shapeFlap(f, 0);
  return f;
}

// e: 0 peeking out of the bag, 1 pulled up and folded over flat
function shapeFlap(f, e) {
  if (Math.abs(e - f.e) < 1e-4) return;
  f.e = e;
  const { nu, nw, inside, half, rise, bend, peek, N } = TIS, cols = nw + 1, L = f.len, sx = f.sx;
  const up = smooth(clamp01(e / 0.6)), over = smooth(clamp01((e - 0.2) / 0.8));
  const sunk = (L - peek) * (1 - up), flat = L - rise - bend;
  const ang = (s) => {
    if (s <= 0) return 0;
    const out = 0.25 + 0.9 * Math.min(1, s / peek) ** 1.5;
    const fold = s < rise ? 0 : s < rise + bend ? (-Math.PI / 2) * (s - rise) / bend : -Math.PI / 2 - f.droop * Math.min(1, (s - rise - bend) / flat) ** 3;
    return out + (fold - out) * over;
  };
  // the centre line from the bottom of the sheet (s from the rim) past its longest edge, in fine steps
  const s0 = -inside - sunk, ds = (L * 1.08 - sunk - s0) / N, C = f.cl;
  let cx = sx * TIS.x, cy = H + f.lift + s0;
  for (let k = 0; k <= N; k++) {
    if (k > 0) { const th = ang(s0 + (k - 0.5) * ds); cx += sx * Math.sin(th) * ds; cy += Math.cos(th) * ds; }
    C[k * 3] = cx; C[k * 3 + 1] = cy; C[k * 3 + 2] = ang(s0 + k * ds);
  }
  const p = f.geo.attributes.position.array;
  for (let k = 0; k < f.sig.length; k++) {
    const s = f.sig[k] - sunk, u = Math.min(N - 1e-4, Math.max(0, (s - s0) / ds)), c = Math.floor(u), t = u - c;
    const x = C[c * 3] + (C[c * 3 + 3] - C[c * 3]) * t, y = C[c * 3 + 1] + (C[c * 3 + 4] - C[c * 3 + 1]) * t;
    const th = C[c * 3 + 2] + (C[c * 3 + 5] - C[c * 3 + 2]) * t, nx = sx * Math.cos(th), ny = -Math.sin(th);   // outward normal
    const w = -half + (2 * half * (k % cols)) / nw, out = smooth(clamp01((s + 0.01) / 0.04));   // smooth down inside the bag
    const off = out * (0.012 * (1 - 0.6 * over) * (Math.cos((Math.PI * w) / (2 * half)) - 0.5) + f.crinkle[k] * (1 - 0.75 * over));
    p[k * 3] = x + nx * off; p[k * 3 + 1] = y + ny * off; p[k * 3 + 2] = w;
  }
  f.geo.attributes.position.needsUpdate = true;
  f.geo.computeVertexNormals();
  f.geo.computeBoundingSphere();
}

// the round sticker that seals the tissue: the shop's orange, a cream ring and monogram
function drawSeal(cv) {
  const x = cv.getContext('2d'), s = cv.width, c = s / 2;
  x.fillStyle = '#c9733f';
  x.fillRect(0, 0, s, s);
  const g = x.createRadialGradient(c * 0.7, c * 0.6, 0, c, c, c);   // a little gloss
  g.addColorStop(0, 'rgba(255,238,215,0.25)'); g.addColorStop(1, 'rgba(40,16,0,0.14)');
  x.fillStyle = g;
  x.fillRect(0, 0, s, s);
  x.strokeStyle = '#f4e8d6'; x.lineWidth = s * 0.02;
  x.beginPath(); x.arc(c, c, s * 0.41, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#f6ecdd'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `400 ${Math.round(s * 0.32)}px ${serifFont()}`;
  x.fillText('CR', c, c + s * 0.02);
}

// ---------------------------------------------------------------- receipt ---
// the receipt for this order: the shop, date and time, each piece (its size, how many) and its price, the total
function drawReceipt(order, no, name) {
  const w = Math.round(RW * RPX), m = 34, ink = '#28221e', faint = '#8b7e72';
  const lines = [];                                   // the same piece in the same size is one line: "Gingham dress · M × 2"
  for (const o of order) {
    const l = lines.find((q) => q.name === o.name && q.size === o.size && q.price === o.price);
    if (l) l.n++; else lines.push({ name: o.name, size: o.size, price: o.price, n: 1 });
  }
  const list = lines.length > 9 ? lines.slice(0, 8) : lines, more = lines.length - list.length;
  const total = order.reduce((a, o) => a + o.price, 0);
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: 498 + 34 * (list.length + (more ? 1 : 0)) + (name ? 30 : 0) });
  const x = cv.getContext('2d');
  x.fillStyle = '#f6f3ed';
  x.fillRect(0, 0, w, cv.height);
  let y = 34;
  const rule = () => { x.fillStyle = faint; for (let i = m; i < w - m; i += 10) x.fillRect(i, y + 12, 5, 2); y += 26; };
  const row = (a, b, font, h, col = ink, tail = '') => {   // (a long name is shortened, never its tail)
    x.font = font; x.fillStyle = col;
    if (b) { x.textAlign = 'right'; x.fillText(b, w - m, y + h * 0.7); }
    const room = w - 2 * m - (b ? x.measureText(b).width + 18 : 0) - (tail ? x.measureText(tail).width : 0);
    let t = a;
    while (t.length > 3 && x.measureText(t).width > room) t = t.slice(0, -2) + '…';
    x.textAlign = 'left'; x.fillText(t + tail, m, y + h * 0.7);
    y += h;
  };
  x.textBaseline = 'alphabetic';
  x.font = `400 50px ${serifFont()}`;
  const word = 'Cloth Room', ww = x.measureText(word).width, dw = x.measureText('.').width;
  x.textAlign = 'left'; x.fillStyle = ink; x.fillText(word, (w - ww - dw) / 2, y + 44);
  x.fillStyle = '#c9733f'; x.fillText('.', (w - ww - dw) / 2 + ww, y + 44);
  y += 58;
  x.font = `500 15px ${MONO}`; x.fillStyle = faint; x.textAlign = 'center';
  if ('letterSpacing' in x) x.letterSpacing = '4px';
  x.fillText('SEE HOW IT MOVES', w / 2, y + 18);
  if ('letterSpacing' in x) x.letterSpacing = '0px';
  y += 30;
  rule();
  const d = new Date(), two = (n) => String(n).padStart(2, '0');
  row(`${two(d.getDate())} ${d.toLocaleString('en', { month: 'short' }).toUpperCase()} ${d.getFullYear()}`,
    `${two(d.getHours())}:${two(d.getMinutes())}`, `400 19px ${MONO}`, 30);
  row(`ORDER ${no}`, '', `400 19px ${MONO}`, 30);
  if (name) row(`TO ${name}`, '', `400 19px ${MONO}`, 30);
  rule();
  for (const l of list) row(l.name, `$${l.price * l.n}`, `400 21px ${MONO}`, 34, ink, `${l.size ? ` · ${l.size}` : ''}${l.n > 1 ? ` × ${l.n}` : ''}`);
  if (more) row(`and ${more} more`, '', `400 21px ${MONO}`, 34, faint);
  rule();
  row(`${order.length} ${order.length === 1 ? 'PIECE' : 'PIECES'}`, '', `400 18px ${MONO}`, 30);
  row('TOTAL', `$${total}`, `600 26px ${MONO}`, 40);
  rule();
  x.font = `400 30px ${serifFont()}`; x.fillStyle = ink; x.textAlign = 'center';
  x.fillText('Thank you.', w / 2, y + 34);
  y += 46;
  let seed = 7 + total;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  x.fillStyle = ink;
  for (let bx = m + 30; bx < w - m - 30;) {           // a barcode
    const bw = 2 + Math.floor(rnd() * 4);
    if (rnd() < 0.6) x.fillRect(bx, y + 6, bw, 48);
    bx += bw + 1;
  }
  return cv;
}

// the receipt's paper, its bottom edge at 0: it curls back at the top, a little cupped
function receiptGeo(len) {
  const g = new THREE.PlaneGeometry(RW, len, 6, 20);
  g.translate(0, len / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = clamp01(p.getY(i) / len), c = p.getX(i) / (RW / 2);   // (a rounding hair below 0 made ** 2.2 NaN)
    p.setZ(i, -0.05 * u ** 2.2 + 0.004 * (1 - c * c));
  }
  g.computeVertexNormals();
  return g;
}

function buildBag(renderer) {
  const face = Object.assign(document.createElement('canvas'), { width: 720, height: 800 });
  const side = Object.assign(document.createElement('canvas'), { width: 256, height: 800 });
  drawPaper(face, true);
  drawPaper(side, false);
  const faceTex = new THREE.CanvasTexture(face), sideTex = new THREE.CanvasTexture(side);
  for (const t of [faceTex, sideTex]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }
  if (document.fonts) document.fonts.ready.then(() => { drawPaper(face, true); faceTex.needsUpdate = true; });
  const grain = grainNormal();
  const paper = (map, sided) => new THREE.MeshStandardMaterial({
    map, roughness: 0.86, normalMap: grain, normalScale: new THREE.Vector2(0.35, 0.35), side: sided,
  });
  const outer = paper(faceTex, THREE.FrontSide), plain = paper(sideTex, THREE.DoubleSide), inner = paper(sideTex, THREE.FrontSide);
  inner.color.setScalar(0.8);                // inside, the paper sits in its own shade

  const group = new THREE.Group();
  const wall = new THREE.PlaneGeometry(W, H, 12, 12);   // front and back bulge out a little
  const p = wall.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / W + 0.5, v = p.getY(i) / H + 0.5;
    p.setZ(i, 0.006 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.15)));
  }
  wall.computeVertexNormals();
  const flat = new THREE.PlaneGeometry(W, H);
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; group.add(m); return m; };
  add(wall, outer, 0, H / 2, D / 2);
  add(wall, outer, 0, H / 2, -D / 2, Math.PI);
  add(flat, inner, 0, H / 2, D / 2 - 0.002, Math.PI);
  add(flat, inner, 0, H / 2, -D / 2 + 0.002);
  group.add(new THREE.Mesh(gusset(1), plain), new THREE.Mesh(gusset(-1), plain));
  const bottom = new THREE.Mesh(new THREE.PlaneGeometry(W, D), plain);
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = 0.002;
  group.add(bottom);
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x2e221b, roughness: 0.75 });
  for (const zs of [1, -1]) group.add(new THREE.Mesh(cordGeo(zs), cordMat));

  // tissue: the left sheet goes over first, the right one over it (a few millimetres higher)
  const tissueMat = new THREE.MeshStandardMaterial({ color: 0xc8c1b5, roughness: 1, side: THREE.DoubleSide });
  // tissue is thin enough to let light through: a side turned away from a light still gets some of it
  // (unlit, its back read as a dark smudge once out of focus)
  tissueMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
      'reflectedLight.directDiffuse += ( irradiance + 0.6 * max( - dot( geometryNormal, directLight.direction ), 0.0 ) * directLight.color ) * BRDF_Lambert( material.diffuseColor );'));
  };
  const flaps = [makeFlap(-1, 0.245, 0.004, 0, 5), makeFlap(1, 0.19, 0.0095, 0.05, 9)];
  for (const f of flaps) group.add(new THREE.Mesh(f.geo, tissueMat));
  const sealCv = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  drawSeal(sealCv);
  const sealTex = new THREE.CanvasTexture(sealCv);
  sealTex.colorSpace = THREE.SRGBColorSpace;
  sealTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (document.fonts) document.fonts.ready.then(() => { drawSeal(sealCv); sealTex.needsUpdate = true; });
  const seal = new THREE.Mesh(new THREE.CircleGeometry(0.03, 48), new THREE.MeshStandardMaterial({ map: sealTex, roughness: 0.42 }));
  seal.rotation.x = -Math.PI / 2;
  seal.visible = false;
  group.add(seal);
  const labelCv = Object.assign(document.createElement('canvas'), { width: Math.round(LW * LPX), height: Math.round(LH * LPX) });
  const labelTex = new THREE.CanvasTexture(labelCv);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  labelTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const label = new THREE.Mesh(labelGeo(), new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.7 }));
  label.position.set(0, LABEL_Y, D / 2);
  label.visible = false;
  group.add(label);
  return { group, flaps, seal, tissueMat, label, labelCv, labelTex };
}

// ------------------------------------------------------------------ folds ---
// Fold lines in the flat pattern's frame (x across, y from 0 at the top down to -length).
// ax 0: a vertical line at x = at; ax 1: a horizontal line at y = at. side: which part folds over.
function planFolds(box, hold) {
  const cx = (box.minX + box.maxX) / 2, L = box.h, folds = [];
  if (hold === 'clips') folds.push({ ax: 0, at: cx, side: -1 });     // one leg (or half) behind the other
  else {
    const a = Math.min(0.17, Math.max(0.1, 0.2 * box.w));            // sides and sleeves to the back
    folds.push({ ax: 0, at: cx - a, side: -1 }, { ax: 0, at: cx + a, side: 1 });
  }
  const n = L > 1.0 ? 3 : L > 0.62 ? 2 : L > 0.36 ? 1 : 0;           // then up, in equal parts
  for (let k = 1; k <= n; k++) folds.push({ ax: 1, at: box.maxY - (L * (n + 1 - k)) / (n + 1), side: -1 });
  return folds;
}

// ------------------------------------------------------------------ label ---
// The white delivery label on the bag's front: the shop's name across the top, then the lines the
// shopper writes their delivery details on, in handwriting (blue-black pen), with a caret on the one
// being written. st: { no, values: [name, address, city, pin, phone], active: field or -1, caret, blink }
function drawLabel(cv, st) {
  const x = cv.getContext('2d'), w = cv.width, h = cv.height, ink = '#28221e', faint = '#8b7e72', pen = '#1d2a56';
  const spaced = (px) => { if ('letterSpacing' in x) x.letterSpacing = `${px}px`; };
  x.fillStyle = '#fcfbf8';
  x.fillRect(0, 0, w, h);
  x.strokeStyle = ink; x.lineWidth = 3;
  x.beginPath();
  if (x.roundRect) x.roundRect(18, 18, w - 36, h - 36, 16); else x.rect(18, 18, w - 36, h - 36);
  x.stroke();
  x.textBaseline = 'alphabetic';
  x.font = `400 58px ${serifFont()}`;                 // the shop's name on top
  const word = 'Cloth Room', ww = x.measureText(word).width, dw = x.measureText('.').width;
  x.textAlign = 'left'; x.fillStyle = ink; x.fillText(word, (w - ww - dw) / 2, 96);
  x.fillStyle = '#c9733f'; x.fillText('.', (w - ww - dw) / 2 + ww, 96);
  x.font = `500 18px ${MONO}`; x.fillStyle = faint; x.textAlign = 'center'; spaced(4);
  x.fillText(`DELIVER TO · NO. ${st.no}`, w / 2, 136);
  spaced(0);
  x.fillStyle = 'rgba(40,34,30,0.3)'; x.fillRect(46, 160, w - 92, 2);
  LABEL_FIELDS.forEach((f, i) => {
    const text = st.values[i] || '';
    x.font = `500 22px ${MONO}`; x.fillStyle = faint; x.textAlign = 'right'; spaced(3);
    x.fillText(f.name, f.x0 - 18, f.y);
    spaced(0);
    for (let dx = f.x0; dx < f.x1; dx += 12) x.fillRect(dx, f.y + 8, 6, 2);   // a dotted line to write on
    let size = 58;
    x.font = `500 ${size}px ${HAND}`;
    x.textAlign = 'left';
    while (size > 30 && x.measureText(text).width > f.x1 - f.x0 - 16) { size -= 2; x.font = `500 ${size}px ${HAND}`; }
    if (text) { x.fillStyle = pen; x.fillText(text, f.x0 + 8, f.y); }
    else if (st.active !== i) { x.fillStyle = 'rgba(29,42,86,0.28)'; x.fillText(f.hint, f.x0 + 8, f.y); }
    if (st.active === i && st.blink) {
      x.fillStyle = pen;
      x.fillRect(f.x0 + 8 + x.measureText(text.slice(0, st.caret)).width + 3, f.y - size * 0.72, 3, size * 0.86);
    }
  });
}

// the label's paper, following the bulge of the bag's front a millimetre and a half out from it
function labelGeo() {
  const g = new THREE.PlaneGeometry(LW, LH, 12, 4), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + LABEL_Y;
    p.setZ(i, 0.006 * Math.sin(Math.PI * (p.getX(i) / W + 0.5)) * Math.sin(Math.PI * Math.min(1, (y / H) * 1.15)) + 0.0015);
  }
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------- bag ---
export function createBag({ scene, camera, renderer, calm = false, onLabel = null }) {
  const { group, flaps, seal, tissueMat, label, labelCv, labelTex } = buildBag(renderer);
  const lab = { no: 0, values: LABEL_FIELDS.map(() => ''), active: -1, caret: 0, blink: true };   // what the label shows
  const redrawLabel = () => { drawLabel(labelCv, lab); labelTex.needsUpdate = true; };
  const TISSUE = tissueMat.color.clone();
  group.visible = false;
  scene.add(group);
  const blank = new THREE.DataTexture(new Uint8Array([246, 243, 237, 255]), 1, 1);   // the receipt's paper till it is printed
  blank.needsUpdate = true;
  const receipt = new THREE.Mesh(receiptGeo(0.1), new THREE.MeshStandardMaterial({ map: blank, roughness: 0.55, side: THREE.DoubleSide }));
  receipt.visible = false;
  scene.add(receipt);
  const light = new THREE.PointLight(0xffdcb6, 0, 3.2, 2);   // always there (no shader rebuild), lit with the bag
  scene.add(light);
  const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, -0.32, 0, 'YXZ'));   // a gusset shows, top toward you
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.06, 0, 0));            // pieces lean back a touch
  const up = new THREE.Vector3(), v = new THREE.Vector3();
  const slot = { p: new THREE.Vector3(), q: new THREE.Quaternion() };

  // a small copy of a garment's fabric that outlives the rail's own textures
  const copyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const copyMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const copyScene = new THREE.Scene();
  copyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMat));
  function fabricCopy(tex, aspect) {
    const rt = new THREE.WebGLRenderTarget(256, Math.max(64, Math.round(256 * aspect)),
      { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    copyMat.map = tex;
    copyMat.needsUpdate = true;
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.render(copyScene, copyCam);
    renderer.setRenderTarget(was);
    copyMat.map = null;
    return rt;
  }

  // Compile the bag's shaders (and those of a piece in the bag, and of the fabric copy) ahead of the
  // first "Add to bag". They must be compiled for the target they draw into: the film pass's
  // render target (linear output), not the screen, or the first add still stalls on them.
  function warm(target) {
    const dummy = new THREE.DataTexture(new Uint8Array([200, 180, 160, 255]), 1, 1);
    dummy.needsUpdate = true;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01),
      new THREE.MeshStandardMaterial({ map: dummy, alphaTest: 0.5, side: THREE.DoubleSide }));
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    group.add(mesh);
    group.visible = seal.visible = receipt.visible = label.visible = true;
    renderer.compile(scene, camera);
    group.visible = seal.visible = receipt.visible = label.visible = false;
    group.remove(mesh);
    copyMat.map = dummy;
    renderer.compile(copyScene, copyCam);
    copyMat.map = null;
    renderer.setRenderTarget(was);
    warmed.push(mesh);   // kept: disposing it would delete the programs just compiled (and mid-compile)
  }
  const warmed = [];

  let show = 0, showFrom = 0, showTo = 0, showT = 1, showDur = T.rise, rising = true;
  let bounce = 0, idle = 0, count = 0, job = null, focusW = 0, focusD = 2.5, scale = 1;   // scale: the bag's, without its squash
  let hold = false;    // more of the same piece are on their way: the bag stays up between them
  const pieces = [];   // { pivot, mesh, rt, mat }, oldest first
  const order = [];    // { name, price } of every piece put in, for the receipt

  function setShow(to) {
    if (showTo === to && showT < 1) return;
    showFrom = show; showTo = to; showT = 0; rising = to > show;
    showDur = rising ? T.rise : T.lower;
  }

  // the bag rides with the camera: held at the lower right, a little turned, its top toward you; at
  // checkout it comes to the middle to be wrapped, then goes down toward you
  let co = null;
  const camQ = new THREE.Quaternion(), qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion(), pA = new THREE.Vector3(), pB = new THREE.Vector3(), pW = new THREE.Vector3(), lightP = new THREE.Vector3();
  function place() {
    camera.updateMatrixWorld();
    camQ.copy(camera.quaternion);
    // to the right of the garment on a wide screen; nearer the middle on a narrow (phone) one
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), hw = -HELD.z * tanH * camera.aspect;
    const x = Math.min(HELD.x, Math.max(0, hw - 0.22));
    // a portrait screen holds a smaller bag, raised clear of the page's controls along the bottom
    const portrait = camera.aspect < 0.85, held = portrait ? 0.74 : 1;
    pA.set(x, HELD.y + (portrait ? 0.3 : 0) - (1 - show) * DOWN, HELD.z);
    qa.copy(tilt);
    lightP.set(x - 0.4, HELD.y + 0.8 + (portrait ? 0.3 : 0), HELD.z + 0.6);   // the light rises with it,
    let lit = (portrait ? 1.6 : 2.4) * show, sc = held;                     // softer: a phone has no shadows to temper the spot
    if (co) {
      if (co.narrow) pB.set(0.02, NARROW.y, WRAP.z).addScaledVector(AWAY, co.away);
      else pB.copy(WRAP).addScaledVector(AWAY, co.away).multiplyScalar(co.k);
      qb.copy(WRAP_Q);
      if (co.lean > 0) {                             // leaning in to write: the label up close, square to you
        pW.set(0, LABEL_Y, D / 2).multiplyScalar(co.sc).applyQuaternion(WRITE_Q);
        pB.lerp(pW.negate().add(v.set(0, co.shiftNow * co.writeD * tanH, -co.writeD)), co.lean);   // (raised above a phone's keyboard)
        qb.slerp(WRITE_Q, co.lean);
      }
      pA.lerp(pB, co.blend);
      sc = held + (co.sc - held) * co.blend;
      qa.slerp(qb, co.blend);
      lightP.lerp(pB.copy(WRAP_LIGHT).multiplyScalar(co.k).lerp(WRITE_LIGHT, co.lean), co.blend);
      lit = (lit + (2.6 * (1 - 0.5 * co.lean) - lit) * co.blend) * (1 - co.away);
    }
    group.position.copy(pA).applyMatrix4(camera.matrixWorld);
    group.quaternion.copy(camQ).multiply(qa);
    const b = Math.sin(bounce * 20) * bounce * 0.6;            // a little squash as a piece lands
    scale = sc;
    group.scale.set(sc * (1 + 0.04 * b), sc * (1 - 0.05 * b), sc * (1 + 0.04 * b));
    group.visible = show > 0.001 || !!co;
    group.updateMatrixWorld();
    light.position.copy(lightP).applyMatrix4(camera.matrixWorld);
    light.intensity = lit;
    // the rail's spotlight reaches the held bag too, and lit by both the tissue tripped the film pass's
    // glow; a stand-in for light linking: the tissue is toned down while the spot is up (not while wrapped)
    tissueMat.color.copy(TISSUE).multiplyScalar(0.6 + 0.4 * (co ? co.dim : 0));
  }

  function checkout() {
    if (job || co || !count) return Promise.resolve(false);
    if (calm) { clearBag(); return Promise.resolve(true); }
    return new Promise((resolve) => {
      // side by side on a wide screen (seen from a little further back if need be, so both fit); on a
      // portrait one the bag is made smaller instead (further back it would go behind the rail)
      const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), narrow = camera.aspect < 0.85;
      const k = narrow ? 1 : Math.max(1, 0.4 / (1.3 * tanH * camera.aspect));
      const scl = narrow ? Math.min(1, (0.7 * 1.25 * tanH * camera.aspect) / 0.18) : 1;   // 70% of the width at its front
      // leaning in, the label takes over a third of the width (most of it on a portrait screen)
      const writeD = Math.min(1.05, Math.max(0.66, (LW * scl) / ((narrow ? 0.82 : 0.36) * 2 * tanH * camera.aspect)));
      co = { t: 0, blend: 0, away: 0, dim: 0, lean: 0, shift: 0, shiftNow: 0, k, sc: scl, narrow, writeD, sealY: 0, sealed: false, stuck: false,
        waiting: false, written: false, no: 1000 + Math.floor(Math.random() * 9000), rl: 0, resolve };
      Object.assign(lab, { no: co.no, values: LABEL_FIELDS.map(() => ''), active: -1, caret: 0, blink: true });
      redrawLabel();
      if (document.fonts) document.fonts.load(`500 66px ${HAND}`).then(() => { if (co) redrawLabel(); });
    });
  }

  // the receipt, printed once the label is written (it carries the name)
  function makeReceipt() {
    const [who, , city] = lab.values.map((v) => v.trim());
    const cv = drawReceipt(order, co.no, who && city ? `${who}, ${city}` : who);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    renderer.initTexture(tex);
    co.rl = cv.height / RPX;
    receipt.geometry.dispose();
    receipt.geometry = receiptGeo(co.rl);
    receipt.material.map = tex;
  }

  // the shopper writes their delivery details on the label (typed in the page); done lets the wrap go on
  function writeLabel(values, active = -1, caret = 0) {
    lab.values = LABEL_FIELDS.map((_, i) => String((values && values[i]) || '').slice(0, 60));
    lab.active = active; lab.caret = caret; lab.blink = true;
    redrawLabel();
  }
  function labelDone() {
    if (!co || !co.waiting) return;
    co.waiting = false; co.written = true;
    lab.active = -1;
    redrawLabel();
    makeReceipt();
  }
  // where the label's two lines (and the whole label) are on screen, in the page's px
  function labelLines(rect) {
    label.updateMatrixWorld();
    const box = (x0, y0, x1, y1) => {
      const xs = [], ys = [];
      for (const [px, py] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
        const q = new THREE.Vector3(px / LPX - LW / 2, LH / 2 - py / LPX, 0.007).applyMatrix4(label.matrixWorld).project(camera);
        xs.push(rect.left + (q.x * 0.5 + 0.5) * rect.width); ys.push(rect.top + (0.5 - q.y * 0.5) * rect.height);
      }
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    };
    return { lines: LABEL_FIELDS.map((f) => box(f.x0 - 8, f.y - 74, f.x1, f.y + 22)), box: box(0, 0, LW * LPX, LH * LPX) };
  }

  function clearBag() {
    for (const pc of pieces) { group.remove(pc.pivot); pc.mesh.geometry.dispose(); pc.mat.dispose(); pc.rt.dispose(); }
    pieces.length = 0;
    order.length = 0;
    count = 0;
  }

  // the wrap, all worked out from the time since the click
  function stepCheckout(dt) {
    if (!co.waiting) co.t += dt;
    if (!co.written && co.t >= CO.lean[1]) {         // leaning in: wait here for the label to be written
      co.t = CO.lean[1];
      if (!co.waiting) { co.waiting = true; if (onLabel) onLabel(); }
      const on = Math.floor(performance.now() / 530) % 2 === 0;   // the caret blinks
      if (on !== lab.blink) { lab.blink = on; redrawLabel(); }
    }
    const t = co.t;
    co.blend = smooth(span(t, CO.present));
    co.lean = smooth(span(t, CO.lean)) * (1 - smooth(span(t, CO.back)));
    co.shiftNow += (co.shift - co.shiftNow) * (1 - Math.exp(-dt * 8));
    co.away = easeIn(span(t, CO.away));
    co.dim = co.blend * (1 - smooth(span(t, CO.away)));
    shapeFlap(flaps[0], span(t, CO.left));
    shapeFlap(flaps[1], span(t, CO.right));
    if (t >= CO.seal[0]) {                           // the sticker comes down on the edge of the top sheet
      if (!seal.visible) {
        const p = flaps[1].geo.attributes.position, k = (TIS.nu - 1) * (TIS.nw + 1) + TIS.nw / 2;
        seal.position.set(p.getX(k), 0, p.getZ(k));
        co.sealY = p.getY(k) + 0.0028;
        seal.visible = true;
      }
      const u = span(t, CO.seal), fall = clamp01(u / 0.55);
      seal.position.y = co.sealY + 0.09 * (1 - easeIn(fall));
      seal.rotation.z = 0.6 * (1 - fall);
      const sq = u < 0.55 ? 1.28 - 0.28 * fall : 1 - 0.07 * Math.sin((Math.PI * (u - 0.55)) / 0.45);
      seal.scale.set(sq, sq, 1);
      if (fall >= 1 && !co.sealed) { co.sealed = true; bounce = 1; }   // pressed on: the bag gives a little
    }
    label.visible = t >= CO.label[0];
    if (label.visible) {                             // the label is put on the front and smoothed down
      const u = span(t, CO.label), e = 1 - (1 - u) ** 3;
      label.position.set(0, LABEL_Y + 0.03 * (1 - e), D / 2 + 0.05 * (1 - e));
      label.rotation.z = -0.14 * (1 - e);
      label.scale.setScalar(1 + 0.08 * (1 - e));
      if (u >= 1 && !co.stuck) { co.stuck = true; bounce = Math.max(bounce, 0.5); }
    }
    if (t >= CO.away[1]) {                           // handed over: the bag is empty and ready again
      clearBag();
      for (const f of flaps) shapeFlap(f, 0);
      seal.visible = false;
      label.visible = false;
      receipt.visible = false;
      receipt.material.map.dispose();
      receipt.material.map = blank;
      show = 0; showTo = 0; showT = 1;
      const done = co.resolve;
      co = null;
      done(true);
    }
  }

  // the receipt feeds up line by line from just below the frame, beside the bag
  function placeReceipt() {
    const k = co.k, tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const p = span(co.t, CO.print), n = 9, fed = (Math.floor(p * n) + smooth((p * n) % 1)) / n;
    const z = co.narrow ? NARROW.rz : RECEIPT.z * k, x = co.narrow ? NARROW.rx * -z * tanH * camera.aspect : RECEIPT.x * k;
    const slot = z * tanH - 0.012 * k;                     // z < 0: the bottom edge of the frame at that depth
    receipt.scale.setScalar(co.sc);
    receipt.position.set(x, slot - co.rl * co.sc * (1 - fed) - 0.6 * k * co.away, z).applyMatrix4(camera.matrixWorld);
    receipt.quaternion.copy(camQ).multiply(RECEIPT_Q);
    receipt.visible = co.t >= CO.print[0];
  }

  // where piece k stands in the bag, in the world: upright, its top just above the rim
  function slotOf(k, hb) {
    const yc = Math.max(hb / 2 + 0.012, H + 0.035 - hb / 2);
    slot.p.set(0, yc, SLOTS[Math.min(k, SLOTS.length - 1)]);
    group.localToWorld(slot.p);
    slot.q.copy(group.quaternion).multiply(lean);
    return slot;
  }

  function add(it, hooks = {}) {
    if (job || co) return Promise.resolve(false);
    if (calm) { count++; order.push({ name: it.product.name, price: it.product.price, size: hooks.size || null }); return Promise.resolve(true); }
    return new Promise((resolve) => {
      const g = it.g, src = it.mesh.geometry, n = src.attributes.position.count;   // (seam points are two vertices)
      const pivot = new THREE.Group();
      pivot.position.copy(it.group.position).add(OFF);
      scene.add(pivot);
      const start = new Float32Array(n * 3), flat = new Float32Array(n * 3);
      for (let v = 0, i = 0; v < n; v++, i += 3) {
        const k = (v < g.n ? v : g.twin[v - g.n]) * 3;
        start[i] = g.pos[k] - OFF.x; start[i + 1] = g.pos[k + 1] - OFF.y; start[i + 2] = g.pos[k + 2] - OFF.z;
        flat[i] = g.flat[k]; flat[i + 1] = g.flat[k + 1]; flat[i + 2] = g.flat[k + 2] * FLATTEN;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(start.slice(), 3));
      geo.setAttribute('uv', src.attributes.uv.clone());
      geo.setIndex(src.index.clone());
      for (const gr of src.groups) geo.addGroup(gr.start, gr.count, gr.materialIndex);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, it.mesh.material);
      mesh.castShadow = it.mesh.castShadow;
      pivot.add(mesh);
      it.mesh.visible = false;                       // the hanger stays on the rail, empty for now
      job = {
        it, hooks, resolve, pivot, mesh, geo, start, flat, base: flat.slice(), out: geo.attributes.position.array,
        folds: planFolds(g.box, it.product.hold), fi: 0, phase: 'unhook', t: 0, moving: null, dz: 0,
        k: Math.min(pieces.length, SLOTS.length - 1),
      };
      setShow(1);
      idle = 0;
    });
  }

  function beginFold() {
    const f = job.folds[job.fi], b = job.base, n = b.length / 3, mv = new Uint8Array(n);
    let zr = Infinity, zm = Infinity;
    for (let i = 0; i < n; i++) {
      if ((b[i * 3 + f.ax] - f.at) * f.side > 0) { mv[i] = 1; zm = Math.min(zm, b[i * 3 + 2]); }
      else zr = Math.min(zr, b[i * 3 + 2]);
    }
    job.moving = mv;
    job.dz = zr === Infinity || zm === Infinity ? 0 : zr - 0.0012 + zm;   // the folded part ends just behind the rest
  }

  // the moving part turns about the fold line, away from you, by th (0..pi)
  function foldTo(th) {
    const f = job.folds[job.fi], b = job.base, o = job.out, mv = job.moving;
    const c = Math.cos(th), s = Math.sin(th), off = (job.dz * (1 - c)) / 2;
    for (let i = 0, k = 0; i < mv.length; i++, k += 3) {
      o[k] = b[k]; o[k + 1] = b[k + 1]; o[k + 2] = b[k + 2];
      if (!mv[i]) continue;
      const u = b[k + f.ax] - f.at, z = b[k + 2];
      o[k + f.ax] = f.at + u * c + f.side * z * s;
      o[k + 2] = -Math.abs(u) * s + z * c + off;
    }
  }

  function makeRoom() {
    if (pieces.length < SLOTS.length) return;       // the oldest goes; the rest move back a place
    const old = pieces.shift();
    group.remove(old.pivot);
    old.mesh.geometry.dispose(); old.mat.dispose(); if (old.rt) old.rt.dispose();
    pieces.forEach((pc, i) => { pc.pivot.position.z = SLOTS[i]; });
  }

  // Pieces already in the shop's cart when the page opens (after a reload, on another page, from the
  // cart page's Checkout): they stand in the bag at once, each folded in its own cloth, and the
  // receipt lists them. list: [{ product, size }], oldest first. Returns, for each, a function to
  // give it its cloth (the garment's front texture) once that has loaded; till then it is plain linen.
  function restore(list) {
    const PW = 0.26, PH = 0.3, fit = Math.min(1, (W - 0.07) / PW), hb = PH * fit;
    return list.map((r) => {
      order.push({ name: r.product.name, price: r.product.price, size: r.size || null });
      count++;
      makeRoom();
      const mat = new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.85 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(PW, PH, 0.035), mat);
      const pivot = new THREE.Group();
      pivot.add(mesh);
      pivot.position.set(0, Math.max(hb / 2 + 0.012, H + 0.035 - hb / 2), SLOTS[pieces.length]);
      pivot.quaternion.copy(lean);
      pivot.scale.set(fit, fit, fit * 0.5);
      group.add(pivot);
      const pc = { pivot, mesh, rt: null, mat };
      pieces.push(pc);
      return (tex) => {                               // the middle of the garment's upper half: cloth, not paper
        if (!pieces.includes(pc)) return;
        const crop = tex.clone();
        crop.repeat.set(0.36, 0.3);
        crop.offset.set(0.32, 0.5);
        pc.rt = fabricCopy(crop, PH / PW);
        crop.dispose();
        mat.map = pc.rt.texture;
        mat.color.set(0xffffff);
        mat.needsUpdate = true;
      };
    });
  }

  function land() {
    const { it, pivot, mesh } = job;
    group.attach(pivot);
    makeRoom();
    const box = it.g.box;
    const rt = fabricCopy(it.mesh.material[0].map, box.h / box.w);
    const mat = new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: 0.5, side: THREE.DoubleSide, roughness: it.fabric.roughness });
    mesh.material = [mat, mat];
    mesh.castShadow = false;
    pieces.push({ pivot, mesh, rt, mat });
    order.push({ name: it.product.name, price: it.product.price, size: job.hooks.size || null });
    count++;
    bounce = 1;
    idle = 0;
    const { resolve, hooks } = job;
    job = null;
    if (hooks.restock) hooks.restock();               // in the bag: now a fresh one for the rail
    resolve(true);
  }

  function update(dt) {
    if (showT < 1) {
      showT = Math.min(1, showT + dt / showDur);
      const e = rising ? backOut(showT) : easeIn(showT);
      show = showFrom + (showTo - showFrom) * e;
    }
    bounce = Math.max(0, bounce - dt * 2.2);
    if (co) {                                        // checkout: the wrap and the receipt, in focus
      stepCheckout(dt);
      place();
      if (co) {
        placeReceipt();
        focusD = camera.position.distanceTo(group.localToWorld(v.set(0, H * 0.5, D / 2)));
        focusW += (1 - focusW) * (1 - Math.exp(-dt * 5));
      }
      return;
    }
    place();
    if (!job) {
      if (hold) idle = 0;
      else if (show > 0 && showTo === 1 && (idle += dt) > T.linger) setShow(0);
      if (show > 0.05 && showTo === 1) {             // the bag is up: it stays in focus until it goes down
        focusD = camera.position.distanceTo(group.getWorldPosition(v));
        focusW += (1 - focusW) * (1 - Math.exp(-dt * 5));
      } else focusW += (0 - focusW) * (1 - Math.exp(-dt * 3));
      return;
    }
    job.t += dt;
    let target = job.pivot, moved = true;
    if (job.phase === 'unhook') {
      const e = smooth(clamp01(job.t / T.unhook)), o = job.out;
      for (let i = 0; i < o.length; i++) o[i] = job.start[i] + (job.flat[i] - job.start[i]) * e;
      if (job.t >= T.unhook) { job.phase = 'fold'; job.t = 0; job.base.set(job.flat); if (job.folds.length) beginFold(); }
    } else if (job.phase === 'fold') {
      if (job.fi < job.folds.length) {
        foldTo(Math.PI * smooth(clamp01(job.t / T.fold)));
        if (job.t >= T.fold + T.gap) {
          job.base.set(job.out);
          job.fi++; job.t = 0;
          if (job.fi < job.folds.length) beginFold();
        }
      } else {
        // folded: centre the piece on its pivot, then off to the bag (and a fresh one for the rail)
        const b = job.base, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < b.length; i += 3) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], b[i + a]); mx[a] = Math.max(mx[a], b[i + a]); }
        const c = [0, 1, 2].map((a) => (mn[a] + mx[a]) / 2);
        for (let i = 0; i < b.length; i += 3) for (let a = 0; a < 3; a++) b[i + a] -= c[a];
        job.out.set(b);
        job.pivot.position.add(v.set(c[0], c[1], c[2]));
        job.size = [mx[0] - mn[0], mx[1] - mn[1]];
        job.fit = Math.min(1, (W - 0.07) / job.size[0]);   // clear of the tissue at the sides
        job.p0 = job.pivot.position.clone();
        job.q0 = job.pivot.quaternion.clone();
        job.phase = 'fly'; job.t = 0;
      }
    } else if (job.phase === 'fly' || job.phase === 'drop') {
      moved = false;                                 // the folded piece now moves whole
      const s = slotOf(job.k, job.size[1] * job.fit);
      up.set(0, 1, 0).applyQuaternion(group.quaternion);
      const above = v.copy(s.p).addScaledVector(up, 0.3);
      if (job.phase === 'fly') {
        const u = clamp01(job.t / T.fly), e = smooth(u);
        // a gentle arc: out of the fold, over the rim of the bag
        job.pivot.position.copy(job.p0).lerp(above, e).addScaledVector(up, 0.12 * Math.sin(Math.PI * u));
        job.pivot.quaternion.slerpQuaternions(job.q0, s.q, e);
        job.pivot.scale.setScalar(1 + (job.fit * scale - 1) * e);   // (the bag may be held smaller)
        if (u >= 1) { job.phase = 'drop'; job.t = 0; }
      } else {
        const u = clamp01(job.t / T.drop);
        job.pivot.position.copy(above).lerp(s.p, easeIn(u));
        job.pivot.quaternion.copy(s.q);
        job.pivot.scale.set(job.fit * scale, job.fit * scale, job.fit * scale * 0.5);   // pressed a little as it goes in
        target = group;
        if (u >= 1) { land(); return; }
      }
    }
    if (moved) {
      job.geo.attributes.position.needsUpdate = true;
      job.geo.computeVertexNormals();
      job.geo.computeBoundingSphere();
    }
    focusD = camera.position.distanceTo(target.getWorldPosition(v));
    focusW += (1 - focusW) * (1 - Math.exp(-dt * 5));
  }

  return {
    add,
    restore,
    update,
    warm,
    // the film pass focuses on what is being folded, then on the bag, then back on the rail
    focus: (base) => base + (focusD - base) * focusW,
    checkout,
    get busy() { return !!job || !!co; },
    set hold(v) { hold = !!v; },
    writeLabel,
    labelDone,
    labelLines,
    // lift the label while writing (screen heights from the middle, + up): a phone's keyboard covers the bottom
    labelShift(y) { if (co) co.shift = y; },
    // how far the room's lights are down for the wrap (0 to 1)
    get dim() { return co ? co.dim : 0; },
    get count() { return count; },
  };
}
