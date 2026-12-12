// CLOTH ROOM "night rack": one category of the catalog hangs on a brass rack in a dark
// boutique. A warm spotlight follows the piece in focus and throws its shadow on the wall behind,
// cool rim light traces the others, and a film pass adds depth of field, glow, grade and grain. The camera dollies along the
// rack; changing category dims the lights while the rack is rehung. Native headings
// (product names) pick the focus as they scroll past.
//
//   <div data-rack data-category="dresses" data-product="gingham-dress"></div>
//   <script type="module" src="rack.js"></script>
//
// window.rack: setCategory(id), category, categories, products, setFocus(id | index), focus,
// order, fps(), stats(). Bubbling events: 'rackcategory' (category id), 'rackfocus' (product id).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import {
  Garment, fabricOf, surfaceNormal, studioEnvironment, makeHanger, TOP_Y, RAIL_Y, RAIL_R,
  loadCatalog, loadGarment, freeDecoded, disposeGarment,
} from './garment.js';
import { createBag } from './bag.js';

const SPACING = 1.05;
const FLOOR_Y = -0.42;
const WALL_Z = -1.1;         // the wall behind the rail: near enough to take the whole shadow of the garment in focus
const STEP = 1 / 120;        // the cloth's time step for the garment in focus
const SIDE_STEP = 1 / 60;    // a longer step for its neighbours, and for pre-settling
const SETTLE = 60;           // before it is shown, each garment hangs for 1 s of simulated time:
                             // it drapes instead of hanging as a flat board
const SLIDE = 0.3;           // garments that appear in view slide along the rail into place, from this far
const SLIDE_T = 1.1;         // ...over this long (s), easing in and out: the cloth trails, then swings
const LOADS = 6;             // garments loading at once (each waits mostly on the network, not on this page)
const COARSE = window.matchMedia('(pointer: coarse)').matches;
// A phone's narrow view shows the garment in focus and little else: it hangs only the few either side
// of it (more as the focus moves on) and takes down those left far behind, so a long rail costs it
// neither the data nor the memory of hanging every piece at once
const NEAR = COARSE ? 3 : Infinity;
const CALM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const POST = /* glsl */ `
  uniform sampler2D tColor, tDepth;
  uniform vec2 uRes;
  uniform float uNear, uFar, uFocus, uAperture, uBlurMax, uShade, uTime, uFade;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
  float cocAt(float z) { return clamp(abs(z - uFocus) / z * uAperture, 0.0, 1.0); }

  void main() {
    vec2 asp = vec2(uRes.y / uRes.x, 1.0);
    float z = lin(texture2D(tDepth, vUv).r);
    float coc = cocAt(z);
    vec3 col = texture2D(tColor, vUv).rgb;

    // depth of field: gather blur sized by each pixel's distance from the focus plane
    float rad = coc * uBlurMax;
    if (rad > 0.0004) {
      vec3 acc = col * 0.5;
      float wsum = 0.5;
      // (a blur longer than the rail's own: each pixel's taps turned at random, or it shows as copies)
      float rot = hash(vUv * uRes + 7.0) * 6.2831853 * clamp((uBlurMax - 0.02) * 120.0, 0.0, 1.0);
      for (int i = 0; i < DOF_SAMPLES; i++) {
        float fi = float(i) + 0.5;
        float r = sqrt(fi / float(DOF_SAMPLES));
        float th = fi * 2.3999632 + rot;
        vec2 uv2 = vUv + vec2(cos(th), sin(th)) * r * rad * asp;
        float z2 = lin(texture2D(tDepth, uv2).r);
        float w = z2 < z - 0.05 ? cocAt(z2) : 1.0;      // a sharp thing in front must not smear over the blur
        acc += texture2D(tColor, uv2).rgb * w;
        wsum += w;
      }
      col = acc / wsum;
    }
    col *= 1.0 - uShade * coc;                          // what is far out of focus, darker (the counter behind the order being changed)

    // soft glow from bright highlights (satin, brass, the spotlit floor)
    vec3 glow = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0471976 + 0.3;
      float rr = mod(float(i), 2.0) < 0.5 ? 0.012 : 0.026;
      glow += max(texture2D(tColor, vUv + vec2(cos(a), sin(a)) * rr * asp).rgb - 0.9, 0.0);
    }
    col += glow * 0.09;

    // grade: warm highlights, slightly cool shadows, deeper blacks
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(col * vec3(0.93, 0.97, 1.06), col * vec3(1.05, 1.0, 0.92), smoothstep(0.05, 0.6, lum));
    col = max(col - 0.008, 0.0) * 1.02;

    vec2 c = vUv - 0.5;
    col *= 1.0 - dot(c * vec2(1.0, 1.25), c * vec2(1.0, 1.25)) * 1.25;          // vignette
    col += (hash(vUv * uRes + floor(uTime * 24.0)) - 0.5) * 0.028 * (0.4 + lum); // fine grain

    gl_FragColor = vec4(max(col, 0.0) * uFade, 1.0);                             // lights down/up between categories
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Lime plaster, as a tile that repeats without a seam: soft patches a hand's width to an arm's length
// across (the trowel's passes) under a fine grain. The spotlight falls on it, so it is seen.
function plasterTexture() {
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 8 / 3);
  // painted in a task of its own (the lights are down for the room's first frames)
  setTimeout(() => { paintPlaster(cv); t.needsUpdate = true; }, 0);
  return t;
}

function paintPlaster(cv) {
  const S = cv.width;
  const g = cv.getContext('2d');
  g.fillStyle = '#6b5a49';
  g.fillRect(0, 0, S, S);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < 150; k++) {
    const x = rnd() * S, y = rnd() * S, r = 30 + rnd() * 120, lightP = rnd() > 0.5;
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        if (x + dx + r < 0 || x + dx - r > S || y + dy + r < 0 || y + dy - r > S) continue;
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        gr.addColorStop(0, lightP ? 'rgba(255,236,210,.07)' : 'rgba(20,12,6,.09)');
        gr.addColorStop(1, lightP ? 'rgba(255,236,210,0)' : 'rgba(20,12,6,0)');
        g.fillStyle = gr;
        g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      }
    }
  }
  const im = g.getImageData(0, 0, S, S), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 7;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(im, 0, 0);
}

export function mountRack(el, opts = {}) {
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', cursor: 'grab', touchAction: opts.scroll ? 'pan-y' : 'none' });   // touches are ours (swipe, flick); in a page that scrolls, up and down is the page's
  el.appendChild(canvas);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e0c0a);
  scene.environmentIntensity = 0.26;   // (scene.environment: set up below, in a task of its own)
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);

  // room: plaster wall, dark polished floor (both stretched to the rack's length)
  const plaster = plasterTexture();
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(1, 8), new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.95 }));
  backWall.position.set(0, 1.5, WALL_Z);
  backWall.receiveShadow = true;
  scene.add(backWall);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 10),
    new THREE.MeshStandardMaterial({ color: 0x3b332f, roughness: 0.42, metalness: 0.0 }));   // (dark, but not black: where the wall ends shows)
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, FLOOR_Y, 2);
  floor.receiveShadow = true;
  scene.add(floor);

  // rack: brass rail on two uprights with feet, as long as the category
  const brass = new THREE.MeshStandardMaterial({ color: 0xb48a4e, metalness: 1, roughness: 0.28 });
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(RAIL_R, RAIL_R, 1, 24), brass);
  rail.rotation.z = Math.PI / 2;
  rail.position.y = RAIL_Y;
  rail.castShadow = true;
  scene.add(rail);
  const ends = [0, 1].map(() => {
    const end = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, RAIL_Y - FLOOR_Y, 16), brass);
    post.position.y = (RAIL_Y + FLOOR_Y) / 2;
    post.castShadow = true;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 12), brass);
    foot.rotation.x = Math.PI / 2;
    foot.position.y = FLOOR_Y + 0.012;
    end.add(post, foot);
    scene.add(end);
    return end;
  });
  function fitRoom(n) {
    const x0 = -0.75, x1 = Math.max(n - 1, 0) * SPACING + 0.75, cx = (x0 + x1) / 2, w = x1 - x0 + 26;
    rail.scale.y = x1 - x0;
    rail.position.x = cx;
    ends[0].position.x = x0;
    ends[1].position.x = x1;
    backWall.scale.x = floor.scale.x = w;
    backWall.position.x = floor.position.x = cx;
    plaster.repeat.x = w / 3;
  }
  fitRoom(5);

  // light: one warm spot beside the camera faces the piece in focus and throws its shadow on the wall
  // behind it, as a shop's spotlight does; a cool and a warm rim from behind, a little sky
  const KEY = 4.2, HEMI = 0.45, ENV = 0.26;
  const WALL = 0.47;                 // how light the plaster reads under the lamp
  const SHADOW = COARSE ? 512 : 1024;
  const spot = new THREE.SpotLight(0xffdcb0, KEY, 14, 0.36, 0.55, 0);   // (no falloff with distance: the wall is lit as the garment is)
  spot.castShadow = true;
  spot.shadow.intensity = 0.9;
  spot.shadow.mapSize.set(SHADOW, SHADOW);
  spot.shadow.radius = SHADOW / 170;  // the soft edge a small lamp gives: about 3 cm on the wall
  spot.shadow.blurSamples = COARSE ? 6 : 8;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0;         // (an offset along the normal put every fold seen from its reverse side in its own shadow)
  spot.shadow.camera.near = 1;
  scene.add(spot, spot.target);
  const RIM_L = 0.9, RIM_R = 0.7;   // (the rims follow the garment's exposure, as the key does)
  // near white, a touch cool, and not strong: a pale blue one turned the inside of the gingham's red sleeve
  // purple (and a deeper, stronger one painted white sleeves blue)
  const rimL = new THREE.DirectionalLight(0xe6eaf2, RIM_L);
  rimL.position.set(-3, 2.4, -2.6);
  scene.add(rimL);
  const rimR = new THREE.DirectionalLight(0xffc896, RIM_R);
  // (high: from low on the right its mirror image in the polished floor lay in the bottom corner of the
  // view, a yellow patch under the price that drew the eye from the garment)
  rimR.position.set(4, 4.6, -2.2);
  scene.add(rimR);
  const hemi = new THREE.HemisphereLight(0x3b332b, 0x0b0908, HEMI);
  scene.add(hemi);

  const roomParts = scene.children.slice();   // the room itself (its shaders are compiled in the background: precompile)

  // add to bag: the garment in focus is folded into a paper bag lifted into view (bag.js)
  const bag = createBag({
    scene, camera, renderer, calm: CALM,
    onLabel: () => el.dispatchEvent(new CustomEvent('racklabel', { bubbles: true })),
    onCounter: () => el.dispatchEvent(new CustomEvent('rackcounter', { bubbles: true })),
    // a piece the bag has no cloth for yet (from the cart): its garment's picture and shape, loaded, copied, freed
    fabric: (id) => {
      const p = catalog && catalog.products[id];
      if (p) loadGarment(p.photo).then((a) => { bag.swatch(id, a.front, { outline: a.meta.outline, hold: p.hold, tex: a.meta.tex }); disposeGarment(a); })
        .catch((e) => console.warn('cloth room: no cloth for', id, e));
    },
  });
  let later = null;      // a change of category or focus asked for while a garment goes into the bag

  // ------------------------------------------------------------ garments ---
  // Each garment in its own group along the rail; physics stays in the group's frame.
  // An item goes wait -> loading -> loaded -> settling (built, hidden) -> ready -> shown (or failed).
  let catalog = null, cat = null;
  let items = [];        // the category on the rail: built as they load, nearest the focus first
  let leaving = [];      // the previous category's garments, on show until the lights are down
  let loads = null;      // this category's loads in flight (older loads find their item dead)
  let focus = 0, focusPos = 0;
  let phase = 'wait', fade = 0, litAt = 0, hungAt = 0;   // lights: 'out' going down, 'wait' rehanging in the dark, 'in'
  let switchT0 = performance.now(), switchMs = null, litMs = null;   // a switch: focus hung, lights fully up

  const rank = (it) => { const d = it.k - focus; return Math.abs(d) * 2 + (d < 0 ? 1 : 0); };   // 0, +1, -1, +2, ...
  const nearest = (want) => { let b = null; for (const it of items) if (want(it) && (!b || rank(it) < rank(b))) b = it; return b; };

  function load(it) {
    const mine = loads;
    it.state = 'loading';
    mine.n++;
    loadGarment(it.product.photo).then((asset) => {
      if (it.dead) { disposeGarment(asset); return; }
      it.asset = asset;
      it.state = 'loaded';
    }, (e) => {
      if (it.dead) return;
      it.state = 'failed';
      console.warn(`cloth room: ${it.id} could not be hung`, e);
    }).finally(() => { mine.n--; });
  }

  const tiles = new Map();   // weave -> its normal tile; each garment draws a clone sized to itself
  function normalMap(fab, g) {
    if (!tiles.has(fab.weave)) {
      const t = new THREE.CanvasTexture(surfaceNormal(fab.weave));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = maxAniso;
      tiles.set(fab.weave, t);
    }
    const t = tiles.get(fab.weave).clone();
    t.repeat.set(g.box.w / (fab.stitch * 8), g.box.h / (fab.stitch * 8));
    return t;
  }

  // How light a garment's cloth is, and its average colour (linear, from the opaque pixels of its
  // photo). The lamps on the garment in focus are set by the lightness, as a photographer would expose:
  // a white tee is not burnt out and a charcoal dress is not lost in the dark. A saturated colour counts
  // by its strongest channel as well as its luminance (red satin has little luminance and burns out as
  // easily as white).
  const TONE = 96;   // samples each way, taken unsmoothed: a thin white stripe is seen as white, not averaged away
  const lumCv = Object.assign(document.createElement('canvas'), { width: TONE, height: TONE });
  const lights = new Float32Array(TONE * TONE);
  function toneOf(tex) {
    const tone = { light: 0.3, high: 0.3, r: 0.5, g: 0.5, b: 0.5 };
    try {
      const c = lumCv.getContext('2d', { willReadFrequently: true });
      c.imageSmoothingEnabled = false;
      c.clearRect(0, 0, TONE, TONE);
      c.drawImage(tex.image, 0, 0, TONE, TONE);
      const d = c.getImageData(0, 0, TONE, TONE).data;
      let light = 0, r = 0, g = 0, bl = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        const R = (d[i] / 255) ** 2.2, G = (d[i + 1] / 255) ** 2.2, B = (d[i + 2] / 255) ** 2.2;
        const l = 0.5 * (0.2126 * R + 0.7152 * G + 0.0722 * B) + 0.5 * Math.max(R, G, B);
        lights[n++] = l;
        light += l; r += R; g += G; bl += B;
      }
      if (n) {
        const top = lights.subarray(0, n).sort().subarray(n - Math.max(1, Math.round(n * 0.04)));   // its lightest 4%
        Object.assign(tone, { light: light / n, high: top.reduce((a, v) => a + v, 0) / top.length, r: r / n, g: g / n, b: bl / n });
      }
    } catch (e) { /* a texture that cannot be read back: middle grey */ }
    return tone;
  }
  // A glossy cloth (satin, nylon) throws the lamp back in a bright band whatever its colour: a little
  // less light for those, and no more of it for a dark one (the band, not the cloth, is what brightens:
  // a black nylon jacket turned grey across the chest). And never so much that the lightest part burns
  // out (the white stripes down navy track pants: the film's glow draws a ghost of whatever does).
  const exposureFor = (it) => {
    const e = Math.min(1.5, Math.max(0.62, Math.sqrt(0.3 / Math.max(it && it.lum ? it.lum : 0.3, 0.02))));
    if (!it || !it.fabric) return e;
    const r = it.fabric.roughness, matt = Math.min(1, Math.max(0, (r - 0.3) / 0.5));
    return Math.min((e > 1 ? 1 + (e - 1) * matt : e) * (0.65 + 0.35 * r), 0.62 / Math.max(it.high || 0.3, 0.3));
  };
  let expo = 1;

  function build(it) {
    const { meta, front, back } = it.asset;
    const fab = it.fabric;
    // grid spacing: 2 cm, but a big garment (a maxi, wide sleeves) gets a coarser grid so its particle
    // count, and the cost of simulating it, stays about that of a midi dress
    const [bw, bh] = meta.size || [0.7, 0.8];
    const g = new Garment({ outline: meta.outline, tex: meta.tex, hold: it.product.hold }, fab,
      Math.max(COARSE ? 0.03 : 0.02, Math.sqrt(bw * bh / 1600)));
    g.back = WALL_Z + 0.03;   // thrown back, it comes to rest against the wall
    const geo = new THREE.BufferGeometry();
    const nv = g.n + g.twin.length;   // (a seam point is drawn as two vertices)
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(g.drawUv, 2));
    geo.setIndex(g.drawIndex);
    geo.addGroup(0, g.frontCount, 0);
    geo.addGroup(g.frontCount, g.drawIndex.length - g.frontCount, 1);
    const nrm = normalMap(fab, g);
    const tone = toneOf(front);     // (before the bitmap goes)
    it.lum = tone.light;
    it.high = tone.high;
    // the nap's sheen in the cloth's own colour, lightened: pure white drew a hard pale line round dark velvet and knits
    const sheenColor = new THREE.Color().setRGB(tone.r, tone.g, tone.b).lerp(new THREE.Color(1, 1, 1), 0.3);
    const mat = (map) => new THREE.MeshPhysicalMaterial({
      map, normalMap: nrm, normalScale: new THREE.Vector2(fab.normal * 0.35, fab.normal * 0.35),
      roughness: fab.roughness, sheen: fab.sheen * 0.5, sheenRoughness: fab.sheenRoughness,
      sheenColor, anisotropy: fab.aniso, side: THREE.DoubleSide,
      // ...and so is what it mirrors, the glossier the cloth the less of it: satin swaying into the lamp's
      // mirror line went white across the whole chest (now it brightens, in its own colour)
      specularColor: sheenColor, specularIntensity: Math.min(1, 0.3 + fab.roughness),
      alphaTest: 0.5,            // the photo's own edge is the silhouette
      alphaToCoverage: true,     // ...softened by the multisampling
    });
    const mesh = new THREE.Mesh(geo, [mat(front), mat(back)]);
    mesh.castShadow = mesh.receiveShadow = true;
    // every garment on the same slim bar with two clips, as the skirts hang (gripping shoulders, strap
    // tops or waistband)
    const hanger = makeHanger('clip', g.clips, meta.tex ? 0.01 : 0);
    hanger.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const group = new THREE.Group();
    group.position.x = it.k * SPACING;
    group.visible = false;
    group.add(mesh, hanger);
    scene.add(group);
    it.compiled = false;           // shown once its shaders are ready (precompile)
    it.compiling = precompile(group).then(() => { it.compiled = true; });
    renderer.initTexture(front);   // upload now, not mid-dolly when the camera first sees it
    renderer.initTexture(back);
    freeDecoded(it.asset);
    Object.assign(it, { g, mesh, hanger, group, nrm, h: SIDE_STEP, settle: SETTLE, state: 'settling' });
    sync(it);
  }

  // one cloth step of h seconds; a garment that changes step keeps its velocity
  function advance(it, h, tt, gst, grb) {
    const g = it.g;
    if (it.h !== h) {
      const s = h / it.h;
      for (let i = 0; i < g.pos.length; i++) g.prev[i] = g.pos[i] - (g.pos[i] - g.prev[i]) * s;
      it.h = h;
    }
    g.step(h, it.fabric, tt + it.phase, CALM ? 0 : 0.75, gst, it.mesh.geometry.attributes.normal.array, grb, 1);
  }

  let stepMs = 3;   // what one cloth step costs on this machine, so pre-settling keeps to its budget
  function settle(it, until, first) {
    let n = 0;
    while (it.settle > 0 && ((first && !n) || performance.now() + stepMs <= until)) {
      const s0 = performance.now();
      advance(it, SIDE_STEP, (SETTLE - it.settle) * SIDE_STEP, noGust, null);
      stepMs += (performance.now() - s0 - stepMs) * 0.1;
      it.settle--;
      n++;
    }
    if (!n) return 0;
    sync(it);
    if (it.settle === 0) it.state = 'ready';
    return n;
  }

  function reveal(it) {
    const g = it.g;
    // in view: it slides along the rail into place from the far side, its hook riding the rail (lowered
    // from above, it fell through the rail); a phone sees little beside the focus
    if (!CALM && Math.abs(it.k - focusPos) < (COARSE ? 1.5 : 3.5)) {
      const d = it.k < focus ? -SLIDE : SLIDE;
      for (let i = 0; i < g.pos.length; i += 3) { g.pos[i] += d; g.prev[i] += d; }
      g.slide = it.from = d;
      it.slid = 0;
      sync(it);
    }
    it.hanger.position.x = g.slide;
    it.group.visible = true;
    it.state = 'shown';
    if (it.k === focus && switchMs === null) switchMs = Math.round(performance.now() - switchT0);
  }

  // the folded one went into the bag: hang a fresh one (settled out of sight, then slid along the rail into place)
  function restock(it) {
    if (it.dead || !it.g) return;
    it.g.reset(0);
    it.mesh.visible = true;
    it.group.visible = false;
    it.settle = SETTLE;
    it.state = 'settling';
    sync(it);
  }

  function disposeItem(it) {
    it.dead = true;
    if (grab && grab.it === it) grab = null;
    if (gustItem === it) gustItem = null;
    if (it.group) {
      scene.remove(it.group);
      // (its materials go once its shaders are ready: three's check on a compile in progress throws on a freed one)
      const free = () => { it.mesh.geometry.dispose(); for (const m of it.mesh.material) m.dispose(); it.nrm.dispose(); };
      if (it.compiled) free(); else it.compiling.then(free);
    }
    if (it.asset) disposeGarment(it.asset);
  }

  // a garment taken down (see NEAR): in its place on the rail, one waiting to be hung again
  function unhang(it) {
    disposeItem(it);
    return { id: it.id, k: it.k, product: it.product, fabric: it.fabric, phase: it.phase, state: 'wait' };
  }

  // the mesh takes the cloth's new shape; its normals (as computeVertexNormals, five times faster) also
  // steer the breeze in the next step
  function sync(it) {
    const geo = it.mesh.geometry, idx = geo.index.array, p = geo.attributes.position.array, nrm = geo.attributes.normal.array;
    const tw = it.g.twin, n3 = it.g.n * 3;
    p.set(it.g.pos);
    for (let j = 0, a = n3; j < tw.length; j++, a += 3) {
      const b = tw[j] * 3;
      p[a] = p[b]; p[a + 1] = p[b + 1]; p[a + 2] = p[b + 2];
    }
    nrm.fill(0);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const bx = p[b], by = p[b + 1], bz = p[b + 2];
      const ux = p[c] - bx, uy = p[c + 1] - by, uz = p[c + 2] - bz;
      const vx = p[a] - bx, vy = p[a + 1] - by, vz = p[a + 2] - bz;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      nrm[a] += nx; nrm[a + 1] += ny; nrm[a + 2] += nz;
      nrm[b] += nx; nrm[b + 1] += ny; nrm[b + 2] += nz;
      nrm[c] += nx; nrm[c + 1] += ny; nrm[c + 2] += nz;
    }
    for (let i = 0; i < nrm.length; i += 3) {
      const l = Math.sqrt(nrm[i] * nrm[i] + nrm[i + 1] * nrm[i + 1] + nrm[i + 2] * nrm[i + 2]) || 1;
      nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l;
    }
    const rim = it.g.rim;                        // the border is shaded as the cloth beside it
    for (let j = 0; j < rim.length; j += 2) {
      const a = rim[j] * 3, b = rim[j + 1] * 3;
      nrm[a] = nrm[b]; nrm[a + 1] = nrm[b + 1]; nrm[a + 2] = nrm[b + 2];
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
    geo.computeBoundingSphere();
  }

  // builds (one a frame) and pre-settling share a few milliseconds a frame, nearest the focus first
  function work(budget) {
    const until = performance.now() + budget;
    let built = false, busy = false;
    for (const it of [...items].sort((a, b) => rank(a) - rank(b))) {
      if (it.state === 'loaded' && !built && scene.environment) { build(it); built = busy = true; }   // (its shaders depend on the environment)
      if (it.state === 'settling' && settle(it, until, !busy)) busy = true;
      if (performance.now() >= until) break;
    }
    return busy;
  }

  // ------------------------------------------------------------ category ---
  function setCategory(id, product) {
    const c = catalog && catalog.categories.find((x) => x.id === id);
    if (!c) return false;
    if (bag.busy) { later = () => setCategory(id, product); return true; }
    const k = product == null ? -1 : c.items.indexOf(product);
    if (cat && c.id === cat.id) { if (k >= 0) setFocus(k); return true; }
    letGo();
    // what is on show leaves with the lights; garments still being hung for an earlier pick go now
    for (const it of items) { if (it.state === 'shown' && fade > 0) leaving.push(it); else disposeItem(it); }
    cat = c;
    focus = Math.max(0, k);
    loads = { n: 0 };
    items = c.items.map((pid, i) => {
      const p = (catalog.products && catalog.products[pid]) || {};
      return { id: pid, k: i, product: p, fabric: fabricOf(p.fabric), phase: i * 0.37, state: 'wait' };
    });
    phase = 'out';
    switchT0 = performance.now();
    switchMs = litMs = null;
    el.dispatchEvent(new CustomEvent('rackcategory', { detail: c.id, bubbles: true }));
    el.dispatchEvent(new CustomEvent('rackfocus', { detail: c.items[focus], bubbles: true }));
    return true;
  }

  // the lights are down: take the old garments off and put the camera on the new focus
  function rehang() {
    for (const it of leaving) disposeItem(it);
    leaving = [];
    fitRoom(items.length);
    focusPos = focus;
    phase = 'wait';
    hungAt = performance.now();
  }

  // the page hears every change of focus (its own product text follows the rack)
  function setFocus(k) {
    if (!cat) return;
    if (bag.busy) { later = () => setFocus(k); return; }
    const i = typeof k === 'number' ? k : cat.items.indexOf(k);
    if (!Number.isInteger(i) || i < 0 || i >= cat.items.length || i === focus) return;
    focus = i;
    // (a phone: what is now well out of reach comes down; a little slack, so a flick back and forth does not rehang it)
    items.forEach((it, j) => { if (Math.abs(j - focus) > NEAR + 2 && it.state !== 'wait' && it.state !== 'failed') items[j] = unhang(it); });
    el.dispatchEvent(new CustomEvent('rackfocus', { detail: cat.items[i], bubbles: true }));
  }

  // focus a product, hanging its category first when it is on another rail
  function showProduct(id) {
    if (cat && cat.items.includes(id)) return setFocus(id);
    const c = catalog.categories.find((x) => x.items.includes(id));
    if (c) setCategory(c.id, id);
  }

  // headings drive the focus (product names in the page's own text blocks)
  function bindHeadings() {
    const names = Object.entries(catalog.products || {}).map(([id, p]) => [String(p.name || '').toUpperCase(), id])
      .filter(([n]) => n).sort((a, b) => b[0].length - a[0].length);
    const heads = [...document.querySelectorAll('h1,h2,h3,h4')].filter((h) => !el.contains(h))
      .map((h) => [h, names.find(([n]) => h.textContent.trim().toUpperCase().startsWith(n))])
      .filter(([, m]) => m).map(([h, [, id]]) => [h, id]);
    if (!heads.length) return;
    const pick = () => {
      let id = heads[0][1];
      for (const [h, pid] of heads) {
        const r = h.getBoundingClientRect();
        if (r.top + r.height / 2 <= window.innerHeight * 0.5 + 4) id = pid;
      }
      showProduct(id);
    };
    window.addEventListener('scroll', () => requestAnimationFrame(pick), { passive: true });
    requestAnimationFrame(pick);
  }

  const catalogReady = loadCatalog().then((c) => {
    catalog = c;
    const cats = c.categories || [];
    c.categories = cats;
    const first = cats.find((x) => x.id === opts.category) || cats.find((x) => x.items.includes(opts.product)) || cats[0];
    if (first) setCategory(first.id, opts.product);
    bindHeadings();
  });
  catalogReady.catch((e) => console.error('cloth room: no catalog', e));

  // ------------------------------------------------------------- film pass ---
  const size = new THREE.Vector2();
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 });
  rt.depthTexture = new THREE.DepthTexture(4, 4);
  const post = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: rt.texture }, tDepth: { value: rt.depthTexture }, uRes: { value: new THREE.Vector2() },
      uNear: { value: camera.near }, uFar: { value: camera.far }, uFocus: { value: 3 }, uAperture: { value: 0.55 }, uBlurMax: { value: 0.02 }, uShade: { value: 0 }, uTime: { value: 0 },
      uFade: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: POST,
    defines: { DOF_SAMPLES: COARSE ? 8 : 16 },   // a phone gets half the blur taps
  });
  const postScene = new THREE.Scene();
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // Shaders compile in the background where the browser can (KHR_parallel_shader_compile): a program
  // drawn before it is ready stalls the whole page until the driver has finished it (the cloth's took
  // half a second on a desktop, longer on a phone). So the room is not drawn until its programs are
  // ready (the lights are down until then anyway), nor a garment shown before its own are. Compiled
  // for the target set at the call: the film pass's, as they are drawn.
  function precompile(obj, cam = camera, into = scene, target = rt) {
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const p = renderer.compileAsync(obj, cam, into);
    renderer.setRenderTarget(was);
    return p;
  }
  // ...and the depth pass that cuts each garment's shadow to its photo's outline (compileAsync does not
  // reach the shadow's own programs; this one has the same settings, so the shadow finds it compiled)
  const depthTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  depthTex.needsUpdate = true;
  const depthWarm = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01),
    new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: depthTex, alphaTest: 0.5, side: THREE.DoubleSide }));
  depthWarm.castShadow = depthWarm.receiveShadow = true;   // (kept: disposing it would delete the program)
  // The rest of the setting up, each part in a task of its own: the page stays answerable meanwhile
  // (on a phone this was one task of almost two seconds). Nothing is drawn until it is done.
  let roomReady = false;
  const nextTask = () => new Promise((r) => setTimeout(r, 0));
  (async () => {
    await nextTask();
    scene.environment = studioEnvironment(renderer);   // (before anything is compiled: the programs depend on it)
    await nextTask();
    bag.warm(rt);        // the bag's shaders, compiled for the target the scene is drawn into
    await nextTask();
    // The room's own parts only, not the scene: a garment or a piece in the bag that is in a compile and
    // taken down before it ends would stop it (three's check throws on a freed material), and the room
    // would stay dark. And three seconds at most: a compile that never reports back (a lost context).
    await Promise.race([
      Promise.all([...roomParts.map((o) => precompile(o)), precompile(depthWarm), precompile(postScene, postCam, postScene, null)]),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
    roomReady = true;
  })();

  let scale = Math.min(window.devicePixelRatio || 1, COARSE ? 1.5 : 1.75);
  function resize() {
    renderer.setPixelRatio(scale);
    renderer.setSize(el.clientWidth, el.clientHeight, false);
    renderer.getDrawingBufferSize(size);
    rt.setSize(size.x, size.y);
    post.uniforms.uRes.value.copy(size);
    camera.aspect = el.clientWidth / Math.max(el.clientHeight, 1);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(el);
  resize();

  // ------------------------------------------------------------- input ---
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane();
  const hitW = new THREE.Vector3();
  let grab = null;
  const gust = { x: 0, y: 0, r: 0.45, vx: 0, vy: 0, vz: 0, s: 0 };
  const noGust = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vz: 0, s: 0 };
  let gustItem = null;
  const setNdc = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (phase !== 'in' || bag.busy) return;
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    const c = Math.round(focusPos);
    const near = items.filter((it) => it.state === 'shown' && it.mesh.visible && Math.abs(it.k - c) <= 2);   // the ones that move
    const hits = ray.intersectObjects(near.map((it) => it.mesh), false);
    if (!hits.length) return;
    const h0 = hits[0];
    const it = near.find((x) => x.mesh === h0.object);
    const local = it.group.worldToLocal(h0.point.clone());
    let i = h0.face.a, bd = Infinity;
    for (const v of [h0.face.a, h0.face.b, h0.face.c]) {
      const d = Math.hypot(it.g.pos[v * 3] - local.x, it.g.pos[v * 3 + 1] - local.y, it.g.pos[v * 3 + 2] - local.z);
      if (d < bd) { bd = d; i = v; }
    }
    if (e.pointerType === 'touch') {
      gustItem = it; Object.assign(gust, { x: local.x, y: local.y, vx: 0, vy: 0.6, vz: -3.2, s: 1 });
      return;
    }
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), h0.point);
    grab = { it, i, tx: local.x, ty: local.y, tz: local.z, vx: 0, vy: 0, vz: 0, t: performance.now(), held: !it.g.inv[i] };
    it.g.inv[i] = 0;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!grab) return;
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hitW)) return;
    const p = grab.it.group.worldToLocal(hitW.clone());
    const now = performance.now(), dt = Math.max((now - grab.t) / 1000, 1 / 240);
    grab.vx = (p.x - grab.tx) / dt; grab.vy = (p.y - grab.ty) / dt; grab.vz = (p.z - grab.tz) / dt;
    grab.tx = p.x; grab.ty = p.y; grab.tz = p.z; grab.t = now;
  });
  function letGo() {
    if (!grab) return;
    const { it, i } = grab;
    if (!grab.held) {
      const k = i * 3, dt = 1 / 120;
      it.g.inv[i] = 1;
      it.g.prev[k] = it.g.pos[k] - grab.vx * dt * 0.6;
      it.g.prev[k + 1] = it.g.pos[k + 1] - grab.vy * dt * 0.6;
      it.g.prev[k + 2] = it.g.pos[k + 2] - grab.vz * dt * 0.6;
    }
    grab = null;
    canvas.style.cursor = 'grab';
  }
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);

  // ------------------------------------------------------------- frame ---
  // (in view: some of it shows; a section that only touches the window's edge counts as intersecting, and is not)
  let visible = false;
  new IntersectionObserver(([en]) => { visible = en.intersectionRatio >= 0.01; }, { threshold: [0, 0.01] }).observe(el);
  const look = new THREE.Vector3();
  let acc = 0, sideAcc = 0, sideTick = 0, lastNow = performance.now(), t = 0, slow = 0, rescale = false, live = [], unseen = 0;
  // (the resolution's steps down, see the end of tick: the times of the last 90 frames counted for them)
  let trial = null, settled = false, lastWork = 0, seen = 0, wasHanging = false;
  const recent = new Float32Array(90);
  const meanOf = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const fetchMore = () => {
    while (loads.n < LOADS) {
      const it = nearest((x) => x.state === 'wait' && Math.abs(x.k - focus) <= NEAR);
      if (!it) break;
      load(it);
    }
  };
  // every garment that is to hang now is hung (a phone leaves those far from the focus waiting)
  const allHung = () => items.every((it) => it.state === 'shown' || it.state === 'failed' || (it.state === 'wait' && Math.abs(it.k - focus) > NEAR));
  const ms = { sim: 0, sync: 0, work: 0 };
  const avg = (key, v) => { ms[key] += (v - ms[key]) * 0.05; };
  // resolves true once ok() holds (checked every frame), false if it has not after wait ms
  const when = (ok, wait) => new Promise((res) => {
    const t0 = performance.now();
    const f = () => { if (ok()) res(true); else if (performance.now() - t0 > wait) res(false); else requestAnimationFrame(f); };
    f();
  });
  function tick(now) {
    requestAnimationFrame(tick);
    if (!cat) { lastNow = now; return; }
    if (!visible) {
      // Further down the page than the window shows: garments go on being hung, and one frame in six
      // is drawn unseen (shaders compiled, textures sent), so the rail is live the moment it is scrolled
      // to. Once all of it hangs and is lit, nothing more is done.
      const idle = phase === 'in' && fade === 1 && allHung();
      unseen++;
      if (idle || unseen % 6) {
        if (!idle) { fetchMore(); work(8); }
        lastNow = now;
        return;
      }
    } else if (unseen) { unseen = 0; fade = 0; }   // scrolled to: the lights come up
    const wall = Math.min(Math.max((now - lastNow) / 1000, 0), 0.25);   // real time, for the lights
    const dt = Math.min(wall, 1 / 20);
    lastNow = now;

    // lights: down for a change of category, up again once the garment in focus hangs
    fade = phase === 'in' ? Math.min(1, fade + wall / 0.6) : Math.max(0, fade - wall / 0.25);
    if (phase === 'in' && fade === 1 && litMs === null) litMs = Math.round(now - switchT0);
    if (phase === 'out' && fade === 0) rehang();
    if (phase === 'wait') {
      const f = items[focus];
      if (!f || f.state === 'shown' || f.state === 'failed' || now - hungAt > 2500) { phase = 'in'; litAt = now; }
    }
    if (phase !== 'out') {
      focusPos += (focus - focusPos) * (1 - Math.exp(-dt * 2.2));
      for (const it of items) if (it.state === 'ready' && it.compiled) reveal(it);
    }
    fetchMore();

    // The piece in focus (and anything being lowered, pulled or blown) takes every 1/120 s step. Its
    // neighbours take one 1/60 s step per 1/60 s, at most one a frame, the next ones out every other
    // one. The rest stay as they settled.
    const c = Math.round(focusPos);
    const fine = [], side = [];
    for (const list of [leaving, items]) {
      for (const it of list) {
        if (it.state !== 'shown') continue;
        const g = it.g;
        if (g.slide) {
          const u = Math.min(1, (it.slid += dt) / SLIDE_T);
          g.slide = u < 1 ? it.from * (1 - u * u * u * (u * (u * 6 - 15) + 10)) : 0;   // (smootherstep)
          it.hanger.position.x = g.slide;
        }
        const r = Math.abs(it.k - c);
        if (r === 0 || g.slide || (grab && grab.it === it) || (gustItem === it && gust.s > 0.01)) fine.push(it);
        else if (r <= 1 && !COARSE) side.push(it);   // (a phone's narrow view hardly shows them: only the focus moves there)
      }
    }
    const c0 = performance.now();
    acc += dt;
    let steps = 0;
    // at most three steps a frame (real time down to 40 fps): below that the cloth runs a little slow
    // rather than asking for more work and making the next frame slower still
    while (acc >= STEP && steps < 3) {
      t += STEP;
      gust.s *= Math.exp(-STEP * 4.5);
      for (const it of fine) advance(it, STEP, t, gustItem === it ? gust : noGust, grab && grab.it === it ? grab : null);
      acc -= STEP;
      steps++;
    }
    if (steps === 3) acc = 0;
    live = steps ? fine.slice() : [];
    sideAcc = Math.min(sideAcc + dt, 2 * SIDE_STEP);
    if (sideAcc >= SIDE_STEP) {
      sideAcc -= SIDE_STEP;
      sideTick++;
      for (const it of side) {
        const r = it.k - c;
        if (Math.abs(r) === 2 && (r < 0) !== (sideTick % 2 === 0)) continue;   // -2 on even ticks, +2 on odd
        advance(it, SIDE_STEP, t, noGust, null);
        live.push(it);
      }
    }
    const c1 = performance.now();
    for (const it of live) sync(it);
    const c2 = performance.now();
    // more time for hanging while the lights are down, just after, or while one near the focus is missing
    const urgent = now - litAt < 1500 || items.some((it) => Math.abs(it.k - focus) <= 2 && it.state !== 'shown' && it.state !== 'failed');
    // (none while a garment goes into the bag: building the rest would stutter the fold)
    if (!bag.busy) work(phase === 'wait' ? 28 : phase === 'out' ? 4 : urgent ? 12 : 5);
    const c3 = performance.now();
    avg('sim', c1 - c0); avg('sync', c2 - c1); avg('work', c3 - c2);

    // camera: three-quarter view from the front left, the rack running back into the room
    const fx = focusPos * SPACING;
    look.set(fx + 0.05, TOP_Y - 0.46, 0);
    const bob = CALM ? 0 : Math.sin(t * 0.35) * 0.02;
    camera.position.set(fx - 1.15, TOP_Y - 0.28 + bob, 2.25);
    camera.lookAt(look);
    // The lamp stands in front of the garment, to the right of the camera and well above it: the shadow
    // lies on the wall to the garment's left and lower. (Lower than 1.7 m, satin threw it back at the
    // camera as a pale band across the chest.) On a narrow screen there is no wall to see that far left,
    // so it stands nearer the camera's line: the shadow stays in view beside the garment.
    const wide = Math.min(1, Math.max(0, (camera.aspect - 0.55) / 0.45));
    spot.position.set(fx - 0.67 + 0.67 * wide, 1.85 - 0.1 * wide, 2.25);
    spot.target.position.set(fx, TOP_Y - 0.5, 0);
    bag.update(Math.min(wall, 0.1));
    const lit = 1 - 0.88 * bag.dim;                       // the room's lights go down while the bag is wrapped
    expo += (exposureFor(items[focus]) - expo) * (1 - Math.exp(-dt * 3));
    spot.intensity = KEY * expo * lit; rimL.intensity = RIM_L * expo * lit; rimR.intensity = RIM_R * expo * lit;
    backWall.material.color.setScalar(WALL / expo);         // the lamp is set for the garment: the wall keeps its tone
    hemi.intensity = HEMI * lit;
    scene.environmentIntensity = ENV * (1 - 0.75 * bag.dim);
    if (later && !bag.busy) { const f = later; later = null; f(); }
    post.uniforms.uFocus.value = bag.focus(camera.position.distanceTo(look));
    post.uniforms.uAperture.value = bag.aperture(0.55);
    post.uniforms.uBlurMax.value = bag.blurMax(0.02);
    post.uniforms.uShade.value = bag.shade;
    post.uniforms.uTime.value = now / 1000;
    post.uniforms.uFade.value = fade * fade * (3 - 2 * fade);

    // a change of resolution is applied here, before drawing: resizing the canvas clears it, and
    // resizing after the frame was drawn showed one blank frame
    if (rescale) { rescale = false; resize(); }
    if (roomReady) {
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    }

    // resolution steps down on a slow machine. Each step is on trial: kept only if the frames then come
    // faster. Where the time goes to the cloth itself (a slow phone's), a smaller picture is only
    // blurrier: the step is taken back, and no more are tried. Not counted: a frame after one that
    // spent more than 8 ms building or settling garments (the time measured for a frame is what the
    // frame before it cost), nor one while a garment goes into the bag. (Light settling counts: on a
    // long rail it goes on for a long while, too long to wait on a slow GPU.)
    const counts = lastWork < 8;
    lastWork = c3 - c2;
    if (phase === 'in' && fade === 1 && counts && !bag.busy) {
      // frames are compared only with frames like themselves: the count starts again when the rail
      // finishes hanging, or begins again
      const hanging = !allHung();
      if (hanging !== wasHanging) { wasHanging = hanging; seen = 0; }
      recent[seen++ % recent.length] = wall;
      if (trial && ++trial.n === recent.length + 10) {
        // (judged on the frames after the first ten at the new size, against as many before it. If the
        // count started again meanwhile, the step is taken back and tried later; given up for good only
        // when the rail is still and a smaller picture was not at least a tenth faster)
        const same = seen > trial.n;
        if (!same || meanOf(recent) > trial.frame * 0.9) {
          scale = trial.scale; rescale = true; settled = same && !hanging;
          slow = -60;   // (not tried again at once: each change of size reallocates the film's buffers)
        }
        trial = null;
      }
      slow = dt > 0.026 ? slow + 1 : slow > 0 ? slow - 1 : slow;
      if (slow > 40 && scale > 0.7 && !trial && !settled && seen >= recent.length) {
        trial = { scale, frame: meanOf(recent), n: 0 };
        scale *= 0.88; slow = 0; rescale = true;
      }
    }
  }
  requestAnimationFrame(tick);

  // a lost and restored GPU context loses the uploaded textures (their decoded pixels are gone): rehang
  canvas.addEventListener('webglcontextrestored', () => {
    if (!cat) return;
    const id = cat.id, p = cat.items[focus];
    for (const it of [...items, ...leaving]) disposeItem(it);
    items = []; leaving = []; cat = null;
    setCategory(id, p);
  });

  function stats() {
    const f = cat && items[focus];
    let speed = 0;
    if (f && f.state === 'shown') {
      const { pos, prev, inv, n } = f.g;
      for (let i = 0; i < n; i++) {
        if (!inv[i]) continue;
        const k = i * 3;
        speed = Math.max(speed, Math.hypot(pos[k] - prev[k], pos[k + 1] - prev[k + 1], pos[k + 2] - prev[k + 2]) / f.h);
      }
    }
    const count = (s) => items.filter((it) => it.state === s).length;
    return {
      category: cat && cat.id, focus: cat && cat.items[focus], items: items.length, shown: count('shown'), failed: count('failed'),
      phase, switchMs, litMs, scale: +scale.toFixed(3), live: live.map((it) => it.k), focusSpeed: +speed.toFixed(3), grabbing: !!grab,
      ms: { sim: +ms.sim.toFixed(2), sync: +ms.sync.toFixed(2), work: +ms.work.toFixed(2) },
      light: { expo: +expo.toFixed(3), lamp: spot.position.toArray().map((v) => +v.toFixed(2)) },
      memory: { ...renderer.info.memory, programs: renderer.info.programs.length },
    };
  }

  const api = {
    setCategory,
    setFocus,
    get category() { return cat ? cat.id : null; },
    get categories() { return catalog ? catalog.categories : []; },
    get products() { return catalog ? catalog.products : {}; },
    get focus() { return cat ? cat.items[focus] : null; },
    get order() { return cat ? cat.items : []; },
    fps: () => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(+(n / 3).toFixed(1)); }; requestAnimationFrame(f); }),
    stats,
    // fold the garment in focus into the bag, qty of it one after another: one is folded and put in, a
    // fresh one is hung and slid along the rail into place, then that one is folded too. Resolves with how many
    // went in (0: none); fires 'rackbag' after each
    async addToBag({ size = null, qty = 1 } = {}) {
      const it = cat && items[focus];
      let n = 0;
      bag.hold = qty > 1;                              // the bag stays up between them
      try {
        for (; n < qty; n++) {
          if (n && !(await when(() => items[focus] === it && it.state === 'shown' && Math.abs(it.g.slide) < 0.01 && !bag.busy, 8000))) break;
          if (!it || items[focus] !== it || it.state !== 'shown' || phase !== 'in' || bag.busy) break;
          if (grab && grab.it === it) letGo();
          if (gustItem === it) gustItem = null;
          if (!(await bag.add(it, { restock: () => restock(it), size }))) break;
          el.dispatchEvent(new CustomEvent('rackbag', { detail: { count: bag.count, product: it.id, size }, bubbles: true }));
        }
      } finally {
        bag.hold = false;
      }
      return n;
    },
    // what is already in the shop's cart, put in the bag at once: [{ id, size }], oldest first (unknown
    // ids are skipped). Each piece gets its own cloth when its garment has loaded (only its texture is
    // used, copied, then freed). Resolves with how many went in; fires 'rackbag'
    async restoreBag(list) {
      await catalogReady;
      const rows = list.filter((r) => catalog.products[r.id]).map((r) => ({ id: r.id, product: catalog.products[r.id], size: r.size || null }));
      if (!rows.length) return 0;
      const cloth = bag.restore(rows);
      const byPhoto = new Map();
      rows.forEach((r, i) => byPhoto.set(r.product.photo, [...(byPhoto.get(r.product.photo) || []), [cloth[i], r.product.hold]]));
      for (const [photo, give] of byPhoto) {
        loadGarment(photo).then((asset) => { for (const [g, hold] of give) g(asset.front, { outline: asset.meta.outline, hold, tex: asset.meta.tex }); disposeGarment(asset); })
          .catch((e) => console.warn('cloth room: no cloth for a piece in the bag', photo, e));
      }
      el.dispatchEvent(new CustomEvent('rackbag', { detail: { count: bag.count, restored: rows.length }, bubbles: true }));
      return rows.length;
    },
    // the bag made to hold just what the shop's cart holds ([{ id, size }], oldest first): left as it is if
    // it already does (or while a piece goes in or it is being wrapped), else emptied and filled again.
    // Resolves with how many it holds; fires 'rackbag'
    async syncBag(list) {
      await catalogReady;
      const rows = list.filter((r) => catalog.products[r.id]);
      const key = (xs) => xs.map((r) => `${r.id}|${r.size || ''}`).sort().join(',');
      if (key(rows) !== key(bag.contents) && bag.empty() && rows.length) await api.restoreBag(rows);
      el.dispatchEvent(new CustomEvent('rackbag', { detail: { count: bag.count }, bubbles: true }));
      return bag.count;
    },
    get bagCount() { return bag.count; },
    get busy() { return bag.busy; },             // a piece going into the bag, or the bag being wrapped
    // wrap the bag (tissue folded over, sealed, a label written on), set it down on the counter and ring
    // it up, then hand it over once paid; fires 'racklabel' when the label waits to be written on
    // (writeLabel, then labelDone), 'rackcounter' when the bill waits to be paid (pay, or editOpen ...
    // editSave to change the order first), and 'rackcheckout' once it has gone. Resolves true when paid,
    // false when it could not start or the order was emptied at the counter; then fires 'rackbag'
    checkout() {
      return bag.checkout().then((ok) => {
        if (ok) el.dispatchEvent(new CustomEvent('rackcheckout', { bubbles: true }));
        el.dispatchEvent(new CustomEvent('rackbag', { detail: { count: bag.count }, bubbles: true }));
        return ok;
      });
    },
    pay: () => bag.pay(),
    payRects() { return bag.payRects(renderer.domElement.getBoundingClientRect()); },   // the ways to pay and the bag, on screen (page px)
    payHover: (k) => bag.payHover(k),            // 'qr', 'card' or null: the display shows which is pointed at
    payLink: (q) => bag.payLink(q),              // the QR code's cells
    // change the order at the counter: spots() gives, for each line, the box in page px where its pile
    // stands (or null); editOpen returns the lines [{ key, id, name, price, size, n, removed }]
    editOpen: (spots) => bag.editOpen(spots),
    editSet: (lines) => bag.editSet(lines),
    editSave: (lines) => bag.editSave(lines),
    // the label: where its lines are on screen (page px), what is written on them, and done
    labelLines() { return bag.labelLines(renderer.domElement.getBoundingClientRect()); },
    writeLabel(lines, active, caret) { bag.writeLabel(lines, active, caret); },
    labelDone() { bag.labelDone(); },
    labelShift(y) { bag.labelShift(y); },        // lift the label while writing (a phone's keyboard)
  };
  el.rack = api;
  return api;
}

if (window.top === window.self) {
  for (const el of document.querySelectorAll('[data-rack]')) {
    window.rack = mountRack(el, { category: el.dataset.category, product: el.dataset.product });
  }
}
