// Add to bag. The garment in focus comes off its hanger and is folded the way a shop folds it:
// sides to the back (trousers and skirts: one half behind the other), then up in halves, thirds or
// quarters. A paper shopping bag is lifted into view at the lower right, the folded piece is set
// upright in it, and the bag goes down out of view again while the rail is hung with a fresh one.
// Folded pieces stand in a row inside the bag (the last five); each keeps a small copy of its own
// fabric, so it stays when the rail changes category. Tissue paper stands up out of both sides.
// Checkout is a gift wrap: the bag comes to the middle as the room dims, the two sheets of tissue
// are folded over the pieces and sealed with a sticker, a paper label is stuck on its front for the
// shopper to write their delivery details on (in handwriting), and then the bag is set down on a cash
// counter beside a customer display: the pieces are rung up on it, the total, and how to pay (a QR code
// to scan with a phone, or a card). A tap on the bag opens it: the pieces come out and stand in front of
// you, the counter out of focus behind, to be changed (size, how many, taken out); put back, the tissue
// is folded over them again. Paid, the bag is handed down to you.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { TOP_Y } from './garment.js';

const W = 0.36, H = 0.40, D = 0.14;                  // the bag, in metres
const HELD = new THREE.Vector3(0.27, -0.56, -1.75);  // its bottom centre in camera space when in view
const DOWN = 0.8;                                    // how far below that it waits out of view
const SLOTS = [-0.04, -0.018, 0.004, 0.026, 0.046];  // where folded pieces stand, back to front
const OFF = new THREE.Vector3(0, TOP_Y + 0.06, 0.28);   // off the hanger: lifted and brought forward
const FLATTEN = 0.08;                                // fabric layers lie this close (of the cloth's panel gap)
const T = { unhook: 0.5, fold: 0.3, gap: 0.05, fly: 0.6, drop: 0.26, rise: 0.5, lower: 0.5, linger: 1.3 };
// checkout, in seconds from the click: [start, end] of each part (the wrap waits at the end of 'lean'
// while the shopper writes on the label, and at the end of 'bill' while they choose how to pay)
const CO = { present: [0, 0.9], left: [0.8, 1.45], right: [1.3, 1.95], seal: [2.05, 2.55], label: [2.55, 2.95], lean: [2.95, 3.6],
  back: [3.6, 4.2], counter: [3.9, 5.0], bill: [5.0, 6.4], away: [6.7, 7.5] };
const WRAP = new THREE.Vector3(-0.05, -0.25, -1.42);     // the bag's bottom centre while it is wrapped (camera space)
const WRAP_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55, -0.18, 0, 'YXZ'));   // its top toward you
const WRAP_LIGHT = new THREE.Vector3(-0.6, 0.35, -0.55);                                   // its own light, in front and to the left
const AWAY = new THREE.Vector3(0.06, -0.78, 0.5);        // then handed down to you
const NARROW = { y: -0.17 };                             // a portrait screen: the bag smaller and higher while it is wrapped
// The cash counter rises into view under the wrapped bag; on it, beside the bag, the customer display.
// Positions are from DESK, a point on the counter's top ahead of you (camera space); a portrait screen
// stacks the display above the bag. The display is larger than life, to be read.
const DESK = new THREE.Vector3(0, -0.3, -1.45);
const LAYOUT = {
  wide: { bag: [-0.3, 0, 0.02], bagQ: [0.08, 0.3, 0], bagS: 1, screen: [0.3, 0.29, -0.06], screenQ: [-0.08, -0.16, 0], screenS: 1, reader: [0.06, 0, 0.2] },
  narrow: { bag: [0, 0, 0.02], bagQ: [0.06, 0.22, 0], bagS: 0.72, screen: [0, 0.54, -0.06], screenQ: [-0.05, 0, 0], screenS: 0.72, reader: null },
};
const SW = 0.5, SH = 1 / 3, SPX = 2100;                  // the display's screen (m) and its px per m (1050 x 700)
const LAMP = new THREE.Vector3(-0.2, 0.9, 0.6);          // the lamp over the counter (from DESK)
const PW = 0.26, PH = 0.3;                               // a folded piece standing in the bag without its fold (m)
const EDIT_D = 0.72;                                     // the pieces taken out to be changed stand this far from you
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

// ------------------------------------------------------------------- bill ---
// the order as lines: the same piece in the same size is one line ("Gingham dress · M × 2")
function linesOf(order) {
  const lines = [];
  for (const o of order) {
    const l = lines.find((q) => q.id === o.id && q.size === o.size);
    if (l) l.n++; else lines.push({ id: o.id, name: o.name, price: o.price, size: o.size, n: 1 });
  }
  return lines;
}
// the rows the bill shows: four lines at most, or three and "and N more"
const billRows = (lines) => (lines.length > 4 ? 4 : lines.length);
// The store's offer, taken off on the bill: the same rule as the shop's automatic discount (Squarespace,
// Discounts: "15% off every piece", any order), which its checkout takes off, so the two totals agree.
// Its cart does not report the discount before checkout, so the rule is kept here: change both together.
const OFFER = { name: '15% off every piece', pct: 15 };
const money = (cents) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;

function roundRect(x, X, Y, w, h, r) {
  x.beginPath();
  if (x.roundRect) x.roundRect(X, Y, w, h, r); else x.rect(X, Y, w, h);
}

// where the two ways to pay are on the display (its canvas, px): a QR code, and a card
const TILES = { qr: { x: 640, y: 40, w: 366, h: 430 }, card: { x: 640, y: 494, w: 366, h: 164 } };

// The customer display at the counter: the shop, the order and who it is for, the pieces as they are
// rung up (b.shown: how many rows so far), the total, then the two ways to pay: a QR code that opens the
// payment page on a phone, and a card, on this screen. Paid by card: the payment page is opening.
// b: { lines, shown, no, who, qr: { n, dark } | null, hover: 'qr' | 'card' | null, paying }
function drawBill(cv, b) {
  const x = cv.getContext('2d'), w = cv.width, h = cv.height;
  const ink = '#efe7da', faint = '#a39686', rule = 'rgba(239,231,218,0.14)', orange = '#c9733f', m = 52, right = 596;
  const spaced = (px) => { if ('letterSpacing' in x) x.letterSpacing = `${px}px`; };
  const fit = (t, room) => { while (t.length > 3 && x.measureText(t).width > room) t = t.slice(0, -2) + '…'; return t; };
  const bg = x.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1d1916'); bg.addColorStop(1, '#100d0b');
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  x.textBaseline = 'alphabetic';
  x.font = `400 56px ${serifFont()}`;                       // the shop, the order, who it is for
  const word = 'Cloth Room', ww = x.measureText(word).width;
  x.textAlign = 'left'; x.fillStyle = ink; x.fillText(word, m, 96);
  x.fillStyle = orange; x.fillText('.', m + ww, 96);
  x.font = `500 20px ${MONO}`; spaced(4); x.fillStyle = faint;
  x.fillText(`ORDER NO. ${b.no}`, m, 142);
  if (b.who) x.fillText(fit(`FOR ${b.who}`.toUpperCase(), right - m), m, 174);
  spaced(0);
  x.fillStyle = rule; x.fillRect(m, 198, right - m, 2);
  const rows = billRows(b.lines), more = b.lines.length - (b.lines.length > 4 ? 3 : b.lines.length);
  for (let i = 0; i < Math.min(rows, b.shown); i++) {        // the lines rung up so far
    const y = 256 + i * 60, l = more && i === 3 ? null : b.lines[i];
    if (i === b.shown - 1 && b.shown <= rows) { x.fillStyle = 'rgba(201,115,63,0.18)'; x.fillRect(m - 16, y - 42, right - m + 32, 58); }   // just rung up
    if (!l) { x.font = `400 32px ${serifFont()}`; x.fillStyle = faint; x.textAlign = 'left'; x.fillText(`and ${more} more`, m, y); continue; }
    const price = `$${l.price * l.n}`, tail = `${l.size ? ` · ${l.size}` : ''}${l.n > 1 ? ` × ${l.n}` : ''}`;
    x.font = `500 30px ${MONO}`; x.fillStyle = ink; x.textAlign = 'right';
    x.fillText(price, right, y);
    const pw = x.measureText(price).width;
    x.font = `400 36px ${serifFont()}`; x.textAlign = 'left';
    const name = fit(l.name, right - m - pw - x.measureText(tail).width - 28);
    x.fillText(name, m, y);
    x.fillStyle = faint; x.fillText(tail, m + x.measureText(name).width, y);
  }
  if (b.shown > rows) {                                     // the offer taken off, then the total
    const pieces = b.lines.reduce((a, l) => a + l.n, 0), sub = 100 * b.lines.reduce((a, l) => a + l.price * l.n, 0);
    const off = Math.round((sub * OFFER.pct) / 100), total = money(sub - off);
    x.font = `400 30px ${serifFont()}`; x.fillStyle = orange; x.textAlign = 'left';
    x.fillText(OFFER.name, m, 500);
    x.font = `500 28px ${MONO}`; x.textAlign = 'right';
    x.fillText(`−${money(off)}`, right, 500);
    x.fillStyle = rule; x.fillRect(m, 536, right - m, 2);
    x.font = `500 20px ${MONO}`; spaced(4); x.fillStyle = faint; x.textAlign = 'left';
    const label = `TOTAL · ${pieces} ${pieces === 1 ? 'PIECE' : 'PIECES'}`;
    x.fillText(label, m, 612);
    const room = right - m - x.measureText(label).width - 28;
    spaced(0);
    let size = 80;                                          // (a long total gets smaller, clear of its label)
    do { x.font = `400 ${size}px ${serifFont()}`; size -= 4; } while (size > 40 && x.measureText(total).width > room);
    x.fillStyle = ink; x.textAlign = 'right';
    x.fillText(total, right, 630);
  }
  x.fillStyle = rule; x.fillRect(right + 22, 40, 2, h - 80);   // between the bill and the ways to pay
  if (b.paying) {
    x.textAlign = 'center'; x.fillStyle = ink; x.font = `400 44px ${serifFont()}`;
    x.fillText('Opening the', 823, 320); x.fillText('payment page', 823, 372);
    x.font = `500 18px ${MONO}`; spaced(4); x.fillStyle = faint; x.fillText('SECURE CHECKOUT', 823, 430); spaced(0);
    return;
  }
  if (b.shown <= rows + 1) return;                          // (the ways to pay once it is all rung up)
  for (const [k, t] of Object.entries(TILES)) {
    roundRect(x, t.x, t.y, t.w, t.h, 22);
    x.fillStyle = b.hover === k ? 'rgba(201,115,63,0.16)' : 'rgba(239,231,218,0.04)'; x.fill();
    x.lineWidth = 3; x.strokeStyle = b.hover === k ? orange : 'rgba(239,231,218,0.22)'; x.stroke();
  }
  const q = TILES.qr, S = 296, qx = q.x + (q.w - S) / 2, qy = q.y + 26;   // the QR code, on white
  roundRect(x, qx, qy, S, S, 12); x.fillStyle = '#fbf8f2'; x.fill();
  if (b.qr) {
    const n = b.qr.n, cell = Math.floor((S - 16) / (n + 6)), o = (S - cell * n) / 2;   // (a quiet edge of three cells or more)
    x.fillStyle = '#111';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (b.qr.dark[r * n + c]) x.fillRect(Math.round(qx + o + c * cell), Math.round(qy + o + r * cell), cell, cell);
  }
  x.textAlign = 'center'; x.fillStyle = ink; x.font = `500 22px ${MONO}`; spaced(4);
  x.fillText('SCAN TO PAY', q.x + q.w / 2, qy + S + 52); spaced(0);
  x.fillStyle = faint; x.font = `400 26px ${serifFont()}`;
  x.fillText('on your phone', q.x + q.w / 2, qy + S + 88);
  const c = TILES.card, cx = c.x + 24, cy = c.y + (c.h - 80) / 2;           // a card: pay by card
  const gold = x.createLinearGradient(cx, cy, cx + 124, cy + 80);
  gold.addColorStop(0, '#d9a76a'); gold.addColorStop(1, '#8c5a2e');
  roundRect(x, cx, cy, 124, 80, 10); x.fillStyle = gold; x.fill();
  roundRect(x, cx + 16, cy + 24, 26, 20, 4); x.fillStyle = '#f0d9a8'; x.fill();   // its chip
  x.fillStyle = 'rgba(20,12,6,0.5)'; x.fillRect(cx + 16, cy + 58, 72, 5);
  x.textAlign = 'left'; x.fillStyle = ink; x.font = `500 22px ${MONO}`; spaced(4);
  x.fillText('PAY BY CARD', cx + 138, c.y + 72); spaced(0);
  x.fillStyle = faint; x.font = `400 26px ${serifFont()}`;
  x.fillText('on this screen', cx + 138, c.y + 110);
}

// ---------------------------------------------------------------- counter ---
// dark walnut boards along the counter (a tile: the grain's waves repeat across it)
function woodTexture() {
  const cv = Object.assign(document.createElement('canvas'), { width: 1024, height: 256 });
  const x = cv.getContext('2d');
  x.fillStyle = '#4a3324';
  x.fillRect(0, 0, 1024, 256);
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) {
    const y0 = rnd() * 256, a = 1.5 + rnd() * 5, f = (Math.PI * 2 * (1 + Math.floor(rnd() * 3))) / 1024, p = rnd() * 6.28;
    x.strokeStyle = rnd() < 0.55 ? `rgba(28,16,9,${0.12 + rnd() * 0.25})` : `rgba(150,108,74,${0.05 + rnd() * 0.12})`;
    x.lineWidth = 0.6 + rnd() * 2.2;
    x.beginPath();
    for (let px = 0; px <= 1024; px += 16) { const yy = y0 + a * Math.sin(px * f + p); if (px) x.lineTo(px, yy); else x.moveTo(px, yy); }
    x.stroke();
  }
  x.fillStyle = 'rgba(14,8,4,0.55)';                        // the joints between the boards
  for (const yb of [0, 64, 128, 192]) x.fillRect(0, yb, 1024, 2);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// a soft dark patch: what a thing standing on the counter shades under and around it
function shadeTexture() {
  const cv = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const x = cv.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.78)'); g.addColorStop(0.5, 'rgba(0,0,0,0.38)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

// the card reader's face: a small screen asking for the card, and its keys
function drawReader(cv) {
  const x = cv.getContext('2d'), w = cv.width, h = cv.height;
  x.fillStyle = '#1b1b1e';
  x.fillRect(0, 0, w, h);
  roundRect(x, 16, 16, w - 32, 132, 10); x.fillStyle = '#0c1411'; x.fill();
  x.fillStyle = '#cfe6da'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `500 24px ${MONO}`;
  x.fillText('TAP OR INSERT', w / 2, 62);
  x.strokeStyle = '#cfe6da'; x.lineWidth = 3;               // the contactless mark
  for (const r of [10, 18, 26]) { x.beginPath(); x.arc(w / 2 - 14, 112, r, -0.7, 0.7); x.stroke(); }
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    roundRect(x, 30 + c * 64, 172 + r * 50, 52, 38, 8);
    x.fillStyle = r === 3 && c !== 1 ? (c ? '#3f6b4f' : '#7a3b33') : '#2c2c31'; x.fill();
  }
}

// the counter: a long walnut top, the customer display on its stand, a card reader, and soft shading
// under what stands on it; its own frame is DESK's (camera axes), set out by a LAYOUT
function buildCounter(renderer) {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const set = new THREE.Group();
  const wood = woodTexture();
  wood.anisotropy = aniso;
  wood.repeat.set(3.6, 2.8);                                // boards 12 cm wide
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.05, 1.4), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.42 }));
  top.position.set(0, -0.025, -0.35);                       // its front edge just below the view, its back far behind
  set.add(top);
  const shadeTex = shadeTexture();
  const shade = (w, d) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, depthWrite: false }));
    s.rotation.x = -Math.PI / 2;
    s.position.y = 0.001;
    return s;
  };
  const bagShade = shade(0.58, 0.3);
  set.add(bagShade);
  const dark = new THREE.MeshStandardMaterial({ color: 0x141110, roughness: 0.35, metalness: 0.3 });
  const disp = new THREE.Group(), head = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.014, 40), dark);
  base.position.y = 0.007;
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.034, 1, 0.022), dark);   // (as tall as the layout needs)
  const screenCv = Object.assign(document.createElement('canvas'), { width: Math.round(SW * SPX), height: Math.round(SH * SPX) });
  const screenTex = new THREE.CanvasTexture(screenCv);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = aniso;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: screenTex }));
  screen.position.z = 0.0115;
  head.add(new THREE.Mesh(new THREE.BoxGeometry(SW + 0.028, SH + 0.028, 0.022), dark), screen);
  disp.add(base, neck, head, shade(0.3, 0.16));
  set.add(disp);
  const readerCv = Object.assign(document.createElement('canvas'), { width: 224, height: 384 });
  drawReader(readerCv);
  const readerTex = new THREE.CanvasTexture(readerCv);
  readerTex.colorSpace = THREE.SRGBColorSpace;
  readerTex.anisotropy = aniso;
  const reader = new THREE.Group(), lying = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.12),
    new THREE.MeshStandardMaterial({ map: readerTex, roughness: 0.35, emissive: 0xffffff, emissiveMap: readerTex, emissiveIntensity: 0.3 }));
  face.rotation.x = -Math.PI / 2;
  face.position.y = 0.0101;
  lying.add(new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.02, 0.125), new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.5 })), face);
  lying.rotation.x = 0.45;                                  // propped up toward you
  lying.position.y = 0.04;
  reader.add(lying, shade(0.17, 0.2));
  reader.rotation.y = -0.3;
  set.add(reader);
  set.visible = false;
  // put the display, the reader and the bag's shade where the layout has them
  function arrange(L) {
    disp.position.set(L.screen[0], 0, L.screen[2]);
    disp.scale.setScalar(L.screenS);
    const yc = L.screen[1] / L.screenS;                     // the screen's middle, in the display's own size
    head.position.y = yc;
    head.rotation.set(L.screenQ[0], L.screenQ[1], L.screenQ[2], 'YXZ');
    neck.scale.y = Math.max(0.01, yc - SH / 2);
    neck.position.y = neck.scale.y / 2;
    bagShade.position.set(L.bag[0], 0.001, L.bag[2]);
    bagShade.scale.setScalar(L.bagS);
    reader.visible = !!L.reader;
    if (L.reader) reader.position.set(L.reader[0], 0, L.reader[2]);
  }
  return { set, screen, screenCv, screenTex, arrange };
}

function buildBag(renderer) {
  const face = Object.assign(document.createElement('canvas'), { width: 720, height: 800 });
  const side = Object.assign(document.createElement('canvas'), { width: 256, height: 800 });
  const faceTex = new THREE.CanvasTexture(face), sideTex = new THREE.CanvasTexture(side);
  for (const t of [faceTex, sideTex]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }
  // painted once the fonts are in (the logo is set in them), in a task of its own: the rail is being set
  // up meanwhile, and the bag is not seen before the first "Add to bag"
  const paint = () => { drawPaper(face, true); drawPaper(side, false); faceTex.needsUpdate = sideTex.needsUpdate = true; };
  setTimeout(() => (document.fonts ? document.fonts.ready : Promise.resolve()).then(paint), 0);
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

// The face a folded piece shows: the top of the garment, its neck (or waist) on top, down to the first
// fold, between the lines its sides were folded behind on. Its size (m), and where it lies on the
// garment's picture (u0, v0, du, dv: tex is where the picture lies on the pattern, as Garment has it).
function foldFace(box, hold, tex) {
  let x0 = box.minX, x1 = box.maxX, y0 = box.minY;
  for (const f of planFolds(box, hold)) {
    if (f.ax === 1) y0 = Math.max(y0, f.at);
    else if (f.side < 0) x0 = Math.max(x0, f.at);
    else x1 = Math.min(x1, f.at);
  }
  const y1 = box.maxY, [tx, ty, tw, th] = tex || [box.minX, box.minY, box.w, box.h];
  return { w: x1 - x0, h: y1 - y0, u0: (x0 - tx) / tw, v0: (y0 - ty) / th, du: (x1 - x0) / tw, dv: (y1 - y0) / th };
}
const boxOf = (outline) => {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
};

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
// hooks: onLabel() the label waits to be written on; onCounter() the bill is rung up and waits for
// payment (pay, or editOpen to change the order); fabric(id) asks for a product's garment picture, to
// be given to swatch(id, texture) (for pieces whose cloth the bag has not seen yet)
export function createBag({ scene, camera, renderer, calm = false, onLabel = null, onCounter = null, fabric = null }) {
  const { group, flaps, seal, tissueMat, label, labelCv, labelTex } = buildBag(renderer);
  const lab = { no: 0, values: LABEL_FIELDS.map(() => ''), active: -1, caret: 0, blink: true };   // what the label shows
  const redrawLabel = () => { drawLabel(labelCv, lab); labelTex.needsUpdate = true; };
  const TISSUE = tissueMat.color.clone();
  group.visible = false;
  scene.add(group);
  const { set, screen, screenCv, screenTex, arrange } = buildCounter(renderer);
  scene.add(set);
  const bill = { lines: [], shown: 0, no: 0, who: '', qr: null, hover: null, paying: false };   // what the display shows
  const drawScreen = () => { drawBill(screenCv, bill); screenTex.needsUpdate = true; };
  if (document.fonts) document.fonts.ready.then(() => { if (co) drawScreen(); });
  const light = new THREE.PointLight(0xffdcb6, 0, 3.2, 2);   // always there (no shader rebuild), lit with the bag
  scene.add(light);
  const editLight = new THREE.PointLight(0xfff0dc, 0, 2.5, 2);   // (the same) lights the pieces taken out to be changed
  scene.add(editLight);
  const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, -0.32, 0, 'YXZ'));   // a gusset shows, top toward you
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.06, 0, 0));            // pieces lean back a touch
  const up = new THREE.Vector3(), v = new THREE.Vector3();
  const slot = { p: new THREE.Vector3(), q: new THREE.Quaternion() };

  // a small copy of a garment's fabric that outlives the rail's own textures
  const copyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const copyMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const copyScene = new THREE.Scene();
  copyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMat));
  function fabricCopy(tex, aspect, w = 256) {
    const rt = new THREE.WebGLRenderTarget(w, Math.max(64, Math.round(w * aspect)),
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

  // A folded piece that stands in the bag without its fold (from the shop's cart, or after the order is
  // changed) and the piles taken out at the counter look as a folded garment does: its face (foldFace:
  // the neck or waist on top, cut to the garment's own edge) over the layers folded behind it, plain
  // cloth (a swatch of the middle of its upper half). Both are copied once per product from its picture
  // (shape: { outline or box, hold, tex }); a piece waits as plain linen till they arrive (asked for once
  // through fabric(id)).
  const faces = new Map(), waiting = new Map(), asked = new Set();
  function swatch(id, tex, shape = null) {
    if (!id || !tex || faces.has(id)) return;
    const fc = shape && (shape.box || shape.outline) ? foldFace(shape.box || boxOf(shape.outline), shape.hold, shape.tex) : null;
    // (cropped by moving the texture's own window for each copy, then back: a clone would mark the
    // picture to be sent to the GPU again, and the rail's garments have let their decoded pixels go)
    const r = tex.repeat.clone(), o = tex.offset.clone();
    const copy = (u0, v0, du, dv, aspect, w) => { tex.repeat.set(du, dv); tex.offset.set(u0, v0); return fabricCopy(tex, aspect, w); };
    const s = { body: copy(0.32, 0.5, 0.36, 0.3, PH / PW), face: null, w: PW, h: PH };
    if (fc) Object.assign(s, { face: copy(fc.u0, fc.v0, fc.du, fc.dv, fc.h / fc.w, 384), w: fc.w, h: fc.h });
    tex.repeat.copy(r);
    tex.offset.copy(o);
    faces.set(id, s);
    const list = waiting.get(id) || [];
    waiting.delete(id);
    for (const f of list) fill(f);
  }
  // a folded piece of product id: { g (its group), w, h (its size, m), onSize (called when that is known) }
  function folded(id) {
    const f = { id, g: new THREE.Group(), w: PW, h: PH, onSize: null };
    fill(f);
    return f;
  }
  function fill(f) {
    unfold(f);
    const s = faces.get(f.id);
    if (!s) {
      f.g.add(new THREE.Mesh(new THREE.BoxGeometry(PW, PH, 0.035), new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.85 })));
      waiting.set(f.id, [...(waiting.get(f.id) || []), f]);
      if (fabric && f.id && !asked.has(f.id)) { asked.add(f.id); fabric(f.id); }
      return;
    }
    f.w = s.w; f.h = s.h;
    // the layers behind: a little lower than the face's shoulders (seen through its neckline) and narrower
    const body = new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.97, s.h * (s.face ? 0.86 : 1), 0.03),
      new THREE.MeshStandardMaterial({ map: s.body.texture, roughness: 0.85 }));
    if (s.face) body.position.set(0, -s.h * 0.07, -0.017);
    f.g.add(body);
    if (s.face) f.g.add(new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h),
      new THREE.MeshStandardMaterial({ map: s.face.texture, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 })));
    if (f.onSize) f.onSize();
  }
  function unfold(f) {                               // (its meshes go; the copies of the cloth are the product's, kept)
    for (const m of [...f.g.children]) { f.g.remove(m); m.geometry.dispose(); m.material.dispose(); }
    const w = waiting.get(f.id);
    if (w && w.includes(f)) w.splice(w.indexOf(f), 1);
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
    group.visible = seal.visible = label.visible = set.visible = true;   // (and the counter's)
    renderer.compile(scene, camera);
    group.visible = seal.visible = label.visible = set.visible = false;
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
  const order = [];    // { id, name, price, size } of every piece put in, for the bill

  function setShow(to) {
    if (showTo === to && showT < 1) return;
    showFrom = show; showTo = to; showT = 0; rising = to > show;
    showDur = rising ? T.rise : T.lower;
  }

  // the bag rides with the camera: held at the lower right, a little turned, its top toward you; at
  // checkout it comes to the middle to be wrapped, is set down on the counter, then goes down toward you
  let co = null, ed = null, blurW = 0, sealY = 0;   // (ed: the order being changed at the counter; blurW: the counter out of focus behind it)
  const camQ = new THREE.Quaternion(), qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion(), pA = new THREE.Vector3(), pB = new THREE.Vector3(), pW = new THREE.Vector3(), lightP = new THREE.Vector3();
  const pC = new THREE.Vector3(), qc = new THREE.Quaternion(), eu = new THREE.Euler();
  const layout = () => (co && co.narrow ? LAYOUT.narrow : LAYOUT.wide);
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
    let cu = 0;
    if (co) {
      if (co.narrow) pB.set(0.02, NARROW.y, WRAP.z);
      else pB.copy(WRAP).multiplyScalar(co.k);
      qb.copy(WRAP_Q);
      let s2 = co.sc;
      if (co.lean > 0) {                             // leaning in to write: the label up close, square to you
        pW.set(0, LABEL_Y, D / 2).multiplyScalar(co.sc).applyQuaternion(WRITE_Q);
        pB.lerp(pW.negate().add(v.set(0, co.shiftNow * co.writeD * tanH, -co.writeD)), co.lean);   // (raised above a phone's keyboard)
        qb.slerp(WRITE_Q, co.lean);
      }
      cu = smooth(span(co.t, CO.counter));
      if (cu > 0) {                                  // set down on the counter as it rises to meet it
        const L = layout();
        pB.lerp(pC.set(L.bag[0], L.bag[1], L.bag[2]).addScaledVector(DESK, co.ck), cu);
        qb.slerp(qc.setFromEuler(eu.set(L.bagQ[0], L.bagQ[1], L.bagQ[2], 'YXZ')), cu);
        s2 += (L.bagS - s2) * cu;
      }
      pB.addScaledVector(AWAY, co.away);             // then handed down to you
      pA.lerp(pB, co.blend);
      sc = held + (s2 - held) * co.blend;
      qa.slerp(qb, co.blend);
      lightP.lerp(pB.copy(WRAP_LIGHT).multiplyScalar(co.k).lerp(WRITE_LIGHT, co.lean).lerp(pC.copy(LAMP).addScaledVector(DESK, co.ck), cu), co.blend);
      lit = (lit + (2.6 * (1 - 0.5 * co.lean) * (1 - cu) + 4.2 * cu - lit) * co.blend) * (1 - co.away) * (1 - 0.45 * blurW);
    }
    // the counter: up under the bag, down again as it is handed over (or put away)
    set.visible = cu > 0;
    if (set.visible) {
      if (set.userData.lay !== layout()) { set.userData.lay = layout(); arrange(set.userData.lay); }
      set.position.copy(DESK).multiplyScalar(co.ck).add(v.set(0, -0.55 * (1 - cu) - 0.6 * co.away, 0)).applyMatrix4(camera.matrixWorld);
      set.quaternion.copy(camQ);
      screen.material.color.setScalar(1 - 0.5 * blurW);   // (and dimmer behind the pieces taken out)
    }
    editLight.position.set(0.12, 0.3, 0.05).applyMatrix4(camera.matrixWorld);
    editLight.intensity = 1.1 * blurW;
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
      // (waiting: for the label; waitPay: at the counter, for payment; cancelled: emptied there, put away;
      // ck: the counter further off on a window too narrow for the bag and the display side by side)
      const ck = narrow ? 1 : Math.max(1, 0.62 / (-DESK.z * tanH * camera.aspect));
      co = { t: 0, blend: 0, away: 0, dim: 0, lean: 0, shift: 0, shiftNow: 0, k, ck, sc: scl, narrow, writeD, sealed: false, stuck: false,
        waiting: false, written: false, waitPay: false, paid: false, cancelled: false, no: 1000 + Math.floor(Math.random() * 9000), resolve };
      Object.assign(lab, { no: co.no, values: LABEL_FIELDS.map(() => ''), active: -1, caret: 0, blink: true });
      Object.assign(bill, { lines: [], shown: 0, no: co.no, who: '', qr: null, hover: null, paying: false });
      redrawLabel();
      if (document.fonts) document.fonts.load(`500 66px ${HAND}`).then(() => { if (co) redrawLabel(); });
    });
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
    const [who, , city] = lab.values.map((s) => s.trim());   // the bill, to be rung up at the counter
    Object.assign(bill, { lines: linesOf(order), shown: 0, who: who && city ? `${who} · ${city}` : who, hover: null, paying: false });
    drawScreen();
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
    for (const pc of pieces) { group.remove(pc.pivot); pc.dispose(); }
    pieces.length = 0;
    order.length = 0;
    count = 0;
  }

  // the sticker comes down on the edge of the top sheet (u: 0 to 1); true once it is pressed on
  function pressSeal(u) {
    if (!seal.visible) {
      const p = flaps[1].geo.attributes.position, k = (TIS.nu - 1) * (TIS.nw + 1) + TIS.nw / 2;
      seal.position.set(p.getX(k), 0, p.getZ(k));
      sealY = p.getY(k) + 0.0028;
      seal.visible = true;
    }
    const fall = clamp01(u / 0.55);
    seal.position.y = sealY + 0.09 * (1 - easeIn(fall));
    seal.rotation.z = 0.6 * (1 - fall);
    const sq = u < 0.55 ? 1.28 - 0.28 * fall : 1 - 0.07 * Math.sin((Math.PI * (u - 0.55)) / 0.45);
    seal.scale.set(sq, sq, 1);
    return fall >= 1;
  }

  // the wrap, all worked out from the time since the click
  function stepCheckout(dt) {
    const atLabel = !co.written && co.t >= CO.lean[1], atPay = !co.paid && co.t >= CO.bill[1];
    if (!atLabel && !atPay) co.t += dt;
    if (!co.written && co.t >= CO.lean[1]) {         // leaning in: wait here for the label to be written
      co.t = CO.lean[1];
      if (!co.waiting) { co.waiting = true; if (onLabel) onLabel(); }
      const on = Math.floor(performance.now() / 530) % 2 === 0;   // the caret blinks
      if (on !== lab.blink) { lab.blink = on; redrawLabel(); }
    }
    if (!co.paid && co.t >= CO.bill[1]) {            // rung up: wait here to be paid (or for the order to be changed)
      co.t = CO.bill[1];
      if (!co.waitPay && !ed) { co.waitPay = true; bill.shown = 99; drawScreen(); if (onCounter) onCounter(); }
    }
    const t = co.t;
    co.blend = smooth(span(t, CO.present));
    co.lean = smooth(span(t, CO.lean)) * (1 - smooth(span(t, CO.back)));
    co.shiftNow += (co.shift - co.shiftNow) * (1 - Math.exp(-dt * 8));
    co.away = easeIn(span(t, CO.away));
    co.dim = co.blend * (1 - smooth(span(t, CO.away)));
    if (t < CO.counter[0]) {                         // (at the counter the editor opens and closes them)
      shapeFlap(flaps[0], span(t, CO.left));
      shapeFlap(flaps[1], span(t, CO.right));
      if (t >= CO.seal[0] && pressSeal(span(t, CO.seal)) && !co.sealed) { co.sealed = true; bounce = 1; }   // pressed on: the bag gives a little
    }
    if (co.written && t >= CO.bill[0] && !co.waitPay && !co.paid) {   // the pieces rung up one after another, the total, how to pay
      const k = Math.floor(span(t, CO.bill) * (billRows(bill.lines) + 2.2));
      if (k !== bill.shown) { bill.shown = k; drawScreen(); }
    }
    if (ed) stepEdit(dt);
    label.visible = t >= CO.label[0];
    if (label.visible) {                             // the label is put on the front and smoothed down
      const u = span(t, CO.label), e = 1 - (1 - u) ** 3;
      label.position.set(0, LABEL_Y + 0.03 * (1 - e), D / 2 + 0.05 * (1 - e));
      label.rotation.z = -0.14 * (1 - e);
      label.scale.setScalar(1 + 0.08 * (1 - e));
      if (u >= 1 && !co.stuck) { co.stuck = true; bounce = Math.max(bounce, 0.5); }
    }
    if (t >= CO.away[1]) {                           // handed over (or put away, emptied): ready again
      clearBag();
      for (const f of flaps) shapeFlap(f, 0);
      seal.visible = false;
      label.visible = false;
      set.visible = false;
      show = 0; showTo = 0; showT = 1;
      const done = co.resolve, paid = !co.cancelled;
      co = null;
      done(paid);
    }
  }

  // paid by card (or the QR code chosen on this screen): the display opens the payment page, and the
  // bag is handed down to you. False if the counter is not waiting to be paid
  function pay() {
    if (!co || !co.waitPay || co.paid || ed) return false;
    co.paid = true; co.waitPay = false;
    Object.assign(bill, { paying: true, hover: null });
    drawScreen();
    return true;
  }
  // where the two ways to pay and the bag are on screen (page px), for the page's buttons over them
  function payRects(rect) {
    const box = (pts) => {
      const xs = [], ys = [];
      for (const p of pts) { p.project(camera); xs.push(rect.left + (p.x * 0.5 + 0.5) * rect.width); ys.push(rect.top + (0.5 - p.y * 0.5) * rect.height); }
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    };
    const tile = (t) => box([[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]]
      .map(([px, py]) => new THREE.Vector3(px / SPX - SW / 2, SH / 2 - py / SPX, 0).applyMatrix4(screen.matrixWorld)));
    const corners = [];
    for (const cx of [-W / 2, W / 2]) for (const cy of [0, H + 0.1]) for (const cz of [-D / 2, D / 2]) corners.push(new THREE.Vector3(cx, cy, cz).applyMatrix4(group.matrixWorld));
    return { qr: tile(TILES.qr), card: tile(TILES.card), bag: box(corners) };
  }

  // ---------------------------------------------------------------- editor ---
  // A tap on the bag at the counter: the seal comes off, the tissue opens, and each line of the order
  // (a product in a size) comes out as a small pile of folded pieces to stand before you where the
  // page has a place for it (spots(): for each line, a box in page px, or null); the counter goes out
  // of focus behind them. Changed (editSet: size, how many, taken out) and saved (editSave), the piles
  // go back in, the tissue is folded over and sealed again, and the bill is rung up anew. Emptied, the
  // checkout ends: the counter goes and the empty bag is put away.
  const mouth = new THREE.Vector3(), camUp = new THREE.Vector3(), tAt = new THREE.Vector3(), tQ = new THREE.Quaternion();
  function stack(p, n) {                            // a pile shows up to four of a line's pieces, the rest under them
    const want = Math.max(1, Math.min(n, 4));
    while (p.slabs.length < want) {
      const k = p.slabs.length, f = folded(p.line.id);
      f.g.position.set(0.016 * k, 0.014 * k, -0.045 * k);
      f.g.rotation.z = [0, 0.05, -0.04, 0.07][k];
      p.g.add(f.g);
      p.slabs.push(f);
    }
    while (p.slabs.length > want) { const f = p.slabs.pop(); p.g.remove(f.g); unfold(f); }
  }
  function editOpen(spots) {
    if (!co || !co.waitPay || co.paid || ed) return null;
    co.waitPay = false;
    const lines = linesOf(order).map((l, key) => ({ key, ...l, removed: false }));
    const piles = lines.map((line) => {
      const p = { line: { ...line }, g: new THREE.Group(), slabs: [], at: new THREE.Vector3(), q: new THREE.Quaternion(), s: 0, from: null, hop: 0, gone: 0 };
      p.g.visible = false;
      scene.add(p.g);
      stack(p, line.n);
      p.s = Math.min(1, (W - 0.07) / p.slabs[0].w) * scale;   // (its size as it stood in the bag)
      return p;
    });
    ed = { phase: 'open', t: 0, spots, lines, piles, keep: null };
    bill.hover = null;
    drawScreen();
    return lines.map((l) => ({ ...l }));
  }
  function editSet(lines) {                         // a line changed on the page: its pile hops, grows, shrinks or drops away
    if (!ed || (ed.phase !== 'out' && ed.phase !== 'edit')) return;
    for (const l of lines) {
      const p = ed.piles[l.key];
      if (!p) continue;
      if (l.size !== p.line.size || l.n !== p.line.n) p.hop = 1;
      if (l.n !== p.line.n) stack(p, l.n);
      p.line = { ...l };
    }
  }
  function editSave(lines) {                        // lines to keep (null: the order as it was)
    if (!ed || (ed.phase !== 'out' && ed.phase !== 'edit')) return false;
    ed.keep = lines ? lines.filter((l) => !l.removed && l.n > 0).map((l) => ({ ...l })) : null;
    if (!lines) for (const p of ed.piles) { p.line = { ...ed.lines[p.line.key] }; stack(p, p.line.n); }   // (those taken out come back)
    ed.phase = 'in'; ed.t = 0;
    for (const p of ed.piles) p.from = null;
    return true;
  }
  // the pose that fills page box r (px) at EDIT_D with a pile of pieces w x h (m), facing you, tipped back a little
  function spotPose(r, rect, i, w, h) {
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), m = (2 * EDIT_D * tanH) / rect.height;   // m per page px there
    const nx = ((r.x + r.w / 2 - rect.left) / rect.width) * 2 - 1, ny = 1 - ((r.y + r.h / 2 - rect.top) / rect.height) * 2;
    tAt.set(nx * EDIT_D * tanH * camera.aspect, ny * EDIT_D * tanH, -EDIT_D).applyMatrix4(camera.matrixWorld);
    tQ.copy(camQ).multiply(qc.setFromEuler(eu.set(-0.16, i % 2 ? 0.12 : -0.12, 0, 'YXZ')));
    return Math.min(r.h / (h + 0.06), r.w / (w + 0.06)) * m;
  }
  function stepEdit(dt) {
    ed.t += dt;
    const rect = renderer.domElement.getBoundingClientRect(), spots = (ed.spots && ed.spots()) || [];
    camUp.set(0, 1, 0).applyQuaternion(camQ);
    mouth.set(0, H * 0.8, 0);
    group.localToWorld(mouth);
    if (ed.phase === 'open') {                       // the seal lifts off, the tissue opens
      const u = clamp01(ed.t / 0.5);
      shapeFlap(flaps[1], 1 - smooth(clamp01(u * 1.4)));
      shapeFlap(flaps[0], 1 - smooth(clamp01(u * 1.4 - 0.4)));
      seal.visible = false;
      if (u >= 1) {
        ed.phase = 'out'; ed.t = 0;
        for (const pc of pieces) pc.pivot.visible = false;
        for (const p of ed.piles) { p.g.visible = true; p.at.copy(mouth); p.q.copy(group.quaternion); }
      }
    }
    ed.piles.forEach((p, i) => {
      if (!p.g.visible) return;
      const r = spots[p.line.key];
      const tS = r ? spotPose(r, rect, i, p.slabs[0].w, p.slabs[0].h) : 0.001;   // (no place for it on the page: it shrinks away)
      if (!r) tAt.copy(mouth), tQ.copy(group.quaternion);
      if (ed.phase === 'out') {                     // out of the bag in an arc, one after another
        const u = clamp01((ed.t - i * 0.08) / 0.7), e = smooth(u);
        if (!p.from) p.from = { s: p.s };
        p.at.copy(mouth).lerp(tAt, e).addScaledVector(camUp, 0.12 * Math.sin(Math.PI * u));
        p.q.copy(group.quaternion).slerp(tQ, e);
        p.s = p.from.s + (tS - p.from.s) * e;
      } else if (ed.phase === 'edit') {             // then they follow their places (a phone's list scrolls)
        const k = 1 - Math.exp(-dt * 12);
        p.at.lerp(tAt, k); p.q.slerp(tQ, k); p.s += (tS - p.s) * k;
      } else if (ed.phase === 'in') {               // back into the bag
        if (p.line.removed) { p.g.visible = false; return; }
        if (!p.from || p.from.at === undefined) p.from = { at: p.at.clone(), q: p.q.clone(), s: p.s };
        const u = clamp01((ed.t - i * 0.06) / 0.6), e = smooth(u);
        p.at.copy(p.from.at).lerp(mouth, e).addScaledVector(camUp, 0.1 * Math.sin(Math.PI * u));
        p.q.copy(p.from.q).slerp(group.quaternion, e);
        p.s = p.from.s + (scale * 0.6 - p.from.s) * e;
        if (u >= 1) { p.g.visible = false; return; }
      }
      p.hop = Math.max(0, p.hop - dt * 3.2);
      p.gone = p.line.removed ? Math.min(1, p.gone + dt * 2.6) : Math.max(0, p.gone - dt * 4);
      const bob = ed.phase === 'edit' ? 0.004 * Math.sin(performance.now() / 650 + i * 1.7) : 0;
      p.g.position.copy(p.at).addScaledVector(camUp, bob + 0.03 * Math.sin(Math.PI * p.hop) - 0.4 * p.gone * p.gone);
      p.g.quaternion.copy(p.q);
      p.g.scale.setScalar(Math.max(0.001, p.s * (1 - 0.7 * p.gone)));
    });
    if (ed.phase === 'out' && ed.t > 0.7 + 0.08 * ed.piles.length) ed.phase = 'edit';
    if (ed.phase === 'in' && ed.piles.every((p) => !p.g.visible)) putBack();
    if (ed && ed.phase === 'close') {                // the tissue folded over again, and sealed
      const u = clamp01(ed.t / 0.55);
      shapeFlap(flaps[0], smooth(clamp01(u * 1.4)));
      shapeFlap(flaps[1], smooth(clamp01(u * 1.4 - 0.4)));
      if (u >= 1 && pressSeal(clamp01((ed.t - 0.55) / 0.45))) endEdit();
    }
  }
  // the pieces kept go back in the bag (standing, in their cloth, under the tissue); none: the checkout ends
  function putBack() {
    const keep = ed.keep || ed.lines;
    for (const pc of pieces) { group.remove(pc.pivot); pc.dispose(); }
    pieces.length = 0; order.length = 0; count = 0;
    stand(keep.flatMap((l) => Array.from({ length: l.n }, () => l)));
    ed.phase = 'close'; ed.t = 0;
    if (count) return;
    dropPiles();                                     // nothing left to pay for: the counter goes, the bag is put away
    co.cancelled = true; co.paid = true;
    Object.assign(bill, { lines: [], shown: 0 });
    drawScreen();
    co.t = CO.away[0];
  }
  function dropPiles() {
    for (const p of ed.piles) { scene.remove(p.g); for (const f of p.slabs) unfold(f); }
    ed = null;
  }
  function endEdit() {                               // sealed again: the bill is rung up anew (if it changed), then payment waits
    dropPiles();
    bounce = Math.max(bounce, 0.6);
    const key = (ls) => JSON.stringify(ls.map((l) => [l.id, l.size, l.n])), now = linesOf(order), same = key(now) === key(bill.lines);
    Object.assign(bill, { lines: now, shown: same ? 99 : 0, hover: null });
    drawScreen();
    co.t = same ? CO.bill[1] : CO.bill[0];
  }

  // How high a piece of height hb stands in the bag (its middle, in the bag's frame). Held up on the rail,
  // its neck (or waist) shows over the rim, and each one further back stands a little higher than the one
  // in front of it (behind: how many stand in front of it); wrapped, they settle to just over the rim,
  // under the tissue (settled: 0 to 1).
  const PEEK = 0.07, STEP_BACK = 0.012, UNDER = 0.035;
  const standY = (hb, behind, settled) => Math.max(hb / 2 + 0.012, H + PEEK + STEP_BACK * behind + (UNDER - PEEK - STEP_BACK * behind) * settled - hb / 2);
  function settle(settled, dt = 0) {                 // (dt: eased there; none: at once)
    pieces.forEach((pc, i) => {
      const y = standY(pc.hb, pieces.length - 1 - i, settled), p = pc.pivot.position;
      p.y = dt ? p.y + (y - p.y) * (1 - Math.exp(-dt * 9)) : y;
    });
  }
  // where piece k stands in the bag, in the world: upright, its neck up (as the newest, in front)
  function slotOf(k, hb) {
    slot.p.set(0, standY(hb, 0, 0), SLOTS[Math.min(k, SLOTS.length - 1)]);
    group.localToWorld(slot.p);
    slot.q.copy(group.quaternion).multiply(lean);
    return slot;
  }

  function add(it, hooks = {}) {
    if (job || co) return Promise.resolve(false);
    if (calm) { count++; order.push({ id: it.id, name: it.product.name, price: it.product.price, size: hooks.size || null }); return Promise.resolve(true); }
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
    old.dispose();
    pieces.forEach((pc, i) => { pc.pivot.position.z = SLOTS[i]; });
  }

  // Pieces put in the bag without the fold: each stands in its slot at once, folded, its neck (or waist)
  // up and its face toward the bag's front (plain linen till its cloth has arrived), and goes on the bill.
  // list: [{ id, name, price, size }], oldest first
  function stand(list) {
    for (const r of list) {
      order.push({ id: r.id, name: r.name, price: r.price, size: r.size || null });
      count++;
      makeRoom();
      const f = folded(r.id), pivot = new THREE.Group();
      pivot.add(f.g);
      pivot.position.z = SLOTS[pieces.length];
      pivot.quaternion.copy(lean);
      const pc = { pivot, hb: PH, dispose: () => unfold(f) };
      f.onSize = () => {                              // as wide as fits between the tissue (how high: settle)
        const fit = Math.min(1, (W - 0.07) / f.w);
        pc.hb = f.h * fit;
        pivot.scale.setScalar(fit);
      };
      f.onSize();
      group.add(pivot);
      pieces.push(pc);
      settle(co ? 1 : 0);
    }
  }
  // Pieces already in the shop's cart when the page opens (after a reload, on another page, from the
  // cart page's Checkout). list: [{ id, product, size }], oldest first. Returns, for each, a function to
  // give it its cloth once its garment has loaded: (front texture, shape: { outline, hold, tex })
  function restore(list) {
    stand(list.map((r) => ({ id: r.id, name: r.product.name, price: r.product.price, size: r.size })));
    return list.map((r) => (tex, shape) => swatch(r.id, tex, shape));
  }

  function land() {
    const { it, pivot, mesh } = job;
    group.attach(pivot);
    makeRoom();
    const box = it.g.box;
    const rt = fabricCopy(it.mesh.material[0].map, box.h / box.w);
    swatch(it.id, it.mesh.material[0].map, { box, hold: it.product.hold, tex: it.g.tex });
    const mat = new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: 0.5, side: THREE.DoubleSide, roughness: it.fabric.roughness });
    mesh.material = [mat, mat];
    mesh.castShadow = false;
    pieces.push({ pivot, hb: job.size[1] * job.fit, dispose: () => { mesh.geometry.dispose(); mat.dispose(); rt.dispose(); } });
    order.push({ id: it.id, name: it.product.name, price: it.product.price, size: job.hooks.size || null });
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
    blurW += ((ed && ed.phase !== 'close' ? 1 : 0) - blurW) * (1 - Math.exp(-dt * 6));
    if (co) {                                        // checkout: the wrap and the counter, in focus
      stepCheckout(dt);
      if (co) settle(smooth(span(co.t, [0.15, 0.75])), dt);   // (the pieces settle under where the tissue will lie)
      place();
      if (co) {                                      // (the pieces taken out, when the order is being changed)
        focusD = camera.position.distanceTo(group.localToWorld(v.set(0, H * 0.5, D / 2)));
        focusD += (EDIT_D - focusD) * blurW;
        focusW += (1 - focusW) * (1 - Math.exp(-dt * 5));
      }
      return;
    }
    settle(0, dt);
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
    // the film pass focuses on what is being folded, then on the bag, then back on the rail; while the
    // order is changed at the counter, a wider aperture and a longer blur put the counter well out of focus
    focus: (base) => base + (focusD - base) * focusW,
    aperture: (base) => base + (3.2 - base) * blurW,
    blurMax: (base) => base + (0.032 - base) * blurW,
    get shade() { return 0.62 * blurW; },            // and darker, the further out of focus
    checkout,
    pay,
    payRects,
    payHover(k) { if (co && bill.hover !== k) { bill.hover = k; drawScreen(); } },
    payLink(q) { if (co) { bill.qr = q; drawScreen(); } },   // the QR code's cells: { n, dark: n * n of 0 or 1 }
    editOpen,
    editSet,
    editSave,
    swatch,
    get busy() { return !!job || !!co; },
    get contents() { return order.map((o) => ({ id: o.id, size: o.size })); },   // what is in it, oldest first
    empty() { if (job || co) return false; clearBag(); return true; },             // (not while a piece goes in or it is wrapped)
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
