// Cloth Room on Squarespace: the night rack, its controls and the gift-wrap checkout, mounted into
// <div id="cloth-room" data-category="dresses"></div> (a Code Block), or into a div of its own on a page
// whose header injection has <meta name="cloth-room" content="dresses">. The site's header injection:
//   <script type="module" src="https://jrkrishh.github.io/cloth-room/site.js"></script>
// In a Code Block the rail is that page section: as tall as the window, behind the section's own
// blocks (a headline, say), scrolling with the page. Any link to #cloth-room goes to it.
// On Squarespace, Add to bag also puts the product in the store's cart (each product's page is
// /shop/p/<catalog id>), and after the wrap and the label, Checkout opens Squarespace's own checkout,
// where the shopper gives their address, phone and payment.
let root = document.getElementById('cloth-room');
const marker = document.querySelector('meta[name="cloth-room"]');
if (!root && marker) {
  root = Object.assign(document.createElement('div'), { id: 'cloth-room' });
  root.dataset.category = marker.content || 'dresses';
  document.body.append(root);
}
const SQS = !!(window.Static && window.Static.SQUARESPACE_CONTEXT);
const SHOP = (root && root.dataset.shop) || '/shop';
// the cart page's Checkout asked for the wrap: a note in this tab's session storage (a #wrap in the
// address is also read, but Squarespace's page scripts can clean the address before this runs). The
// note stays until the wrap starts: the editor's preview loads a page that a script opened twice
const WRAP_ASKED = (() => {
  let at = 0;
  try { at = Number(sessionStorage.getItem('cr-wrap')) || 0; } catch (e) { /* storage off */ }
  return !!root && (location.hash === '#wrap' || Date.now() - at < 60000);
})();
const wrapTaken = () => { try { sessionStorage.removeItem('cr-wrap'); } catch (e) { /* storage off */ } };
if (WRAP_ASKED && location.hash === '#wrap') history.replaceState(null, '', location.pathname + location.search);
const SECTION = root && root.closest('section');   // the page section it was put in, if any

const CSS = `
  body.cr-on { overflow: hidden; background: #0e0c0a; }
  body.sqs-edit-mode-active .cr { display: none !important; }   /* the editor is editing the page: out of the way */
  body.cr-on.sqs-edit-mode-active { overflow: visible; background: none; }
  .cr { --cr-top: 90px; color: #efe7da; font: 400 16px/1.6 Manrope, sans-serif; }
  .cr-scene { position: fixed; inset: 0; z-index: 0; background: #0e0c0a; }
  .cr .mono { font: 500 11px/1.5 "IBM Plex Mono", monospace; letter-spacing: .18em; text-transform: uppercase; }
  .cr-cats { position: fixed; top: var(--cr-top); left: 36px; right: 36px; z-index: 2; display: flex; gap: 28px; overflow-x: auto; scrollbar-width: none; justify-content: center; }
  .cr-cats::-webkit-scrollbar { display: none; }
  .cr-cats button { all: unset; cursor: pointer; white-space: nowrap; padding: 4px 0; opacity: .55; border-bottom: 1px solid transparent; transition: opacity .3s, border-color .3s; }
  .cr-cats button:hover { opacity: .85; }
  .cr-cats button.on { opacity: 1; border-bottom-color: #c9733f; }
  .cr-cats button:focus-visible { outline: 1px solid #c9733f; outline-offset: 4px; }
  .cr-hero { position: fixed; left: 36px; bottom: 44px; z-index: 2; max-width: 560px; pointer-events: none; }
  .cr-hero h1 { font: 330 clamp(40px, 5vw, 80px)/.98 Fraunces, serif; font-variation-settings: "SOFT" 70; margin: 14px 0 0; letter-spacing: -.01em; color: #efe7da; }
  .cr-tag { position: fixed; right: 36px; bottom: 44px; z-index: 2; text-align: right; pointer-events: none; }
  .cr-tag > * { pointer-events: auto; }    /* (its empty parts and a phone's dark fade let a drag or swipe through to the cloth) */
  .cr-tag .name { font: 380 34px/1 Fraunces, serif; margin: 8px 0 10px; }
  .cr-tag .price { font: 380 26px/1 Fraunces, serif; margin-right: 14px; }
  .cr-btn { border: 1px solid rgba(239,231,218,.35); background: transparent; color: #efe7da; border-radius: 999px; padding: 11px 18px; font: 600 13px Manrope, sans-serif; cursor: pointer; }
  .cr-btn.solid { background: #efe7da; color: #0e0c0a; border-color: #efe7da; }
  .cr-btn:disabled { opacity: .55; cursor: default; }
  .cr-tag .cr-btn + .cr-btn { margin-left: 8px; }
  /* size (one must be picked) and how many */
  .cr-opts { display: flex; justify-content: flex-end; align-items: center; gap: 18px; margin: 2px 0 14px; }
  .cr-sizes, .cr-qty { display: flex; align-items: center; gap: 6px; }
  .cr-sizes .lbl { opacity: .7; margin-right: 4px; transition: color .3s, opacity .3s; }
  .cr-opts button { all: unset; box-sizing: border-box; cursor: pointer; height: 30px; min-width: 30px; padding: 0 8px; text-align: center; line-height: 28px;
                    border: 1px solid rgba(239,231,218,.3); border-radius: 999px; transition: background .2s, color .2s, border-color .2s, opacity .2s; }
  .cr-opts button:hover { border-color: rgba(239,231,218,.75); }
  .cr-opts button:focus-visible { outline: 1px solid #c9733f; outline-offset: 3px; }
  .cr-opts button:disabled { opacity: .35; cursor: default; }
  .cr-sizes button[aria-checked=true] { background: #efe7da; color: #0e0c0a; border-color: #efe7da; }
  .cr-sizes.need .lbl { color: #c9733f; opacity: 1; }
  .cr-sizes.need button { border-color: #c9733f; animation: cr-nudge .45s ease; }
  @keyframes cr-nudge { 25% { transform: translateX(-3px); } 75% { transform: translateX(3px); } }
  .cr-qty button { border-color: transparent; padding: 0; font-size: 15px; }
  .cr-qty [data-f=qty] { min-width: 18px; text-align: center; }
  .cr-nav { position: fixed; right: 36px; top: 50%; z-index: 2; display: grid; gap: 10px; }
  .cr-count { text-align: center; opacity: .7; letter-spacing: .12em; }
  .cr-hero, .cr-tag, .cr-nav, .cr-cats { transition: opacity .6s ease; }
  body.cr-wrapping .cr-hero, body.cr-wrapping .cr-tag, body.cr-wrapping .cr-nav, body.cr-wrapping .cr-cats { opacity: 0; pointer-events: none; }
  body.cr-wrapping #header, body.cr-wrapping header.header { opacity: 0; pointer-events: none; transition: opacity .6s ease; }
  body.cr-on:not(.sqs-edit-mode-active) #header, body.cr-on:not(.sqs-edit-mode-active) #header a { color: #efe7da !important; }   /* light over the dark room */
  body.cr-on:not(.sqs-edit-mode-active) #header svg { stroke: #efe7da !important; }
  body.cr-on:not(.sqs-edit-mode-active) .sqs-empty-section { display: none; }   /* the editor's "Empty Page" note, over the rail in the owner's preview */
  .cr-thanks { position: fixed; inset: 0; z-index: 3; display: grid; place-content: center; text-align: center; pointer-events: none; padding: 0 24px;
               background: radial-gradient(closest-side, rgba(14,12,10,.55), rgba(14,12,10,0)); opacity: 0; transition: opacity .6s ease; }
  .cr-thanks.on { opacity: 1; }
  .cr-thanks .t1 { font: 340 clamp(40px, 6vw, 92px)/1 Fraunces, serif; font-variation-settings: "SOFT" 80; margin-bottom: 14px; }
  .cr-thanks .dot { color: #c9733f; }
  .cr-label[hidden] { display: none; }
  .cr-label .lab-in { position: fixed; z-index: 4; opacity: 0; border: 0; padding: 0; margin: 0; font-size: 16px; cursor: text; }
  .cr-label .hint, .cr-label .done { position: fixed; z-index: 4; transform: translateX(-50%); white-space: nowrap; }
  .cr-label .hint { opacity: .8; }
  .cr-label .done { background: #1d2a56; border-color: #1d2a56; color: #f7f3ec; }
  @media (max-width: 760px) {
    /* categories: a strip that scrolls sideways, fading at its edges, tall enough for a thumb */
    .cr-cats { left: 0; right: 0; padding: 0 22px; gap: 22px; justify-content: flex-start;
               -webkit-mask-image: linear-gradient(90deg, transparent, #000 22px, #000 calc(100% - 22px), transparent);
               mask-image: linear-gradient(90deg, transparent, #000 22px, #000 calc(100% - 22px), transparent); }
    .cr-cats button { padding: 12px 0; }
    /* the line sits under the categories until they start browsing */
    .cr-hero { left: 22px; right: 22px; top: calc(var(--cr-top) + 52px); bottom: auto; }
    .cr-hero h1 { font-size: 30px; margin-top: 8px; }
    body.cr-played .cr-hero { opacity: 0; }
    /* the piece and its buttons: a bar along the bottom, over a dark fade */
    .cr-tag { left: 0; right: 0; bottom: 0; text-align: left; display: grid; grid-template-columns: 1fr auto; column-gap: 12px; align-items: baseline;
              padding: 64px 22px calc(20px + env(safe-area-inset-bottom));
              background: linear-gradient(to top, rgba(14,12,10,.94), rgba(14,12,10,.85) 55%, rgba(14,12,10,0)); }
    .cr-tag [data-f=fabric] { grid-column: 1 / -1; grid-row: 1; }
    .cr-tag .name { font-size: 26px; margin: 6px 0 14px; grid-row: 2; grid-column: 1; }
    .cr-tag .price { font-size: 22px; margin: 0; grid-row: 2; grid-column: 2; }
    .cr-opts { grid-row: 3; grid-column: 1 / -1; justify-content: space-between; gap: 8px; margin: 0 0 14px; }
    .cr-sizes .lbl { display: none; }
    .cr-opts button { height: 40px; min-width: 40px; line-height: 38px; }   /* a thumb's size */
    .cr-tag .cr-btn { padding: 14px 20px; font-size: 15px; grid-row: 4; }
    .cr-tag .cr-btn + .cr-btn { margin-left: 0; }
    .cr-tag:has([data-f=checkout][hidden]) [data-f=add] { grid-column: 1 / -1; }
    /* previous, count, next: one row just above it (and a swipe does the same) */
    .cr-nav { top: auto; right: 50%; transform: translateX(50%); bottom: calc(230px + env(safe-area-inset-bottom)); grid-auto-flow: column; align-items: center; gap: 14px; }
    .cr-nav [data-f=prev] { order: 1; } .cr-nav .cr-count { order: 2; } .cr-nav [data-f=next] { order: 3; }
    .cr-nav .cr-btn { width: 44px; height: 44px; padding: 0; background: rgba(14,12,10,.35); }
    body.cr-adding .cr-nav { opacity: 0; pointer-events: none; }   /* the bag is up where the row is */
  }
  @media (max-height: 520px) { .cr-hero { display: none; } }   /* a phone on its side: no room for the line */
  body.cr-kb .cr-label .hint { display: none; }                 /* the keyboard is up: they are writing already */
  /* in a page section: the rail is the section's backdrop and scrolls with the page */
  section.cr-rail, section.cr-before { min-height: 100vh !important; min-height: 100svh !important; }   /* and so is the screen before it, whatever height the section was given: Explore, then the rail */
  section.cr-rail { background: #0e0c0a; }
  .cr-flow .cr { position: absolute; inset: 0; --cr-top: 28px; pointer-events: auto; }   /* Squarespace takes the pointer off a section's background: the rail takes it back */
  .cr-flow .cr-scene, .cr-flow .cr-cats, .cr-flow .cr-hero, .cr-flow .cr-tag, .cr-flow .cr-nav { position: absolute; }
  .cr.cr-native .cr-hero { display: none; }                     /* the section has its own headline blocks */
  body.cr-flow:not(.sqs-edit-mode-active) section.cr-rail .content-wrapper { pointer-events: none; transition: opacity .6s ease; }   /* a drag goes through to the cloth */
  body.cr-flow:not(.sqs-edit-mode-active) section.cr-rail .content-wrapper :is(a, button) { pointer-events: auto; }
  body.cr-flow.cr-wrapping { overflow: hidden; }                /* the wrap takes the whole window: the page waits */
  body.cr-flow.cr-wrapping section.cr-rail .content-wrapper { opacity: 0; }
  @media (max-width: 760px) { body.cr-flow.cr-played section.cr-rail .content-wrapper { opacity: 0; } }
`;

const HTML = `
  <div class="cr-scene"></div>
  <nav class="mono cr-cats" aria-label="Categories"></nav>
  <div class="cr-hero"><div class="mono">New on the rail · Winter 26</div><h1>See how it moves before you buy it.</h1></div>
  <div class="cr-tag"><div class="mono" data-f="fabric"></div><div class="name" data-f="name"></div>
    <div class="cr-opts"><div class="mono cr-sizes" data-f="sizes" role="radiogroup" aria-label="Size"><span class="lbl">Size</span></div>
      <div class="mono cr-qty" role="group" aria-label="How many"><button type="button" data-f="less" aria-label="One fewer">−</button><span data-f="qty" aria-live="polite">1</span><button type="button" data-f="more" aria-label="One more">+</button></div></div>
    <span class="price" data-f="price"></span><button class="cr-btn solid" data-f="add">Add to bag</button><button class="cr-btn" data-f="checkout" hidden>Checkout</button></div>
  <div class="cr-nav"><button class="cr-btn" data-f="prev" aria-label="Previous">←</button><button class="cr-btn" data-f="next" aria-label="Next">→</button><div class="mono cr-count" data-f="count"></div></div>
  <div class="cr-thanks" aria-live="polite"><div class="t1"><span data-f="thanksT">Wrapped</span><span class="dot">.</span></div><div class="mono">Next: confirm and pay</div></div>
  <form class="cr-label" data-f="labelUI" hidden autocomplete="on">
    <div class="mono hint" data-f="labHint"></div>
    <input class="lab-in" name="name" autocomplete="name" maxlength="40" enterkeyhint="next" aria-label="Name">
    <input class="lab-in" name="address" autocomplete="address-line1" maxlength="60" enterkeyhint="next" aria-label="Address">
    <input class="lab-in" name="city" autocomplete="address-level2" maxlength="30" enterkeyhint="next" aria-label="City">
    <input class="lab-in" name="pin" autocomplete="postal-code" maxlength="10" inputmode="numeric" enterkeyhint="next" aria-label="PIN code">
    <input class="lab-in" name="phone" type="tel" autocomplete="tel" maxlength="20" enterkeyhint="go" aria-label="Phone">
    <button class="cr-btn solid done" type="submit" data-f="labDone">Proceed to checkout</button>
  </form>
`;

// ------------------------------------------------------------ Squarespace ---
// The store's item for a product, from its page's JSON view (fetched once per product): its id and
// its variants (each product has a Size option, XS to XL: a variant per size, with its own SKU).
const items = new Map();
function storeItem(id) {
  if (!items.has(id)) {
    items.set(id, fetch(`${SHOP}/p/${id}?format=json`, { credentials: 'same-origin' })
      .then((r) => { if (!r.ok) throw new Error(`no product page for ${id} (${r.status})`); return r.json(); })
      .then((j) => ({ id: j.item.id, variants: (j.item.structuredContent && j.item.structuredContent.variants) || [] }))
      .catch((e) => { items.delete(id); throw e; }));
  }
  return items.get(id);
}
const crumb = () => decodeURIComponent((document.cookie.match(/(?:^|;\s*)crumb=([^;]+)/) || [])[1] || '');
// put qty of the product, in the size picked, in the cart (the endpoint Squarespace's own Add to Cart
// buttons use: the size is the variant's SKU; it takes a quantity: checked live, 2 on a line of 2 made 4)
async function addToCart(id, qty = 1, size = null) {
  const it = await storeItem(id);
  const v = it.variants.find((x) => x.attributes && x.attributes.Size === size);
  const r = await fetch(`/api/commerce/shopping-cart/entries?crumb=${encodeURIComponent(crumb())}`, {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemId: it.id, sku: v ? v.sku : null, additionalFields: 'null', quantity: qty }),
  });
  if (!r.ok) throw new Error(`cart: ${r.status}`);
  const cart = await r.json();
  // the header's cart count is not told by this endpoint: set it here
  const n = (cart.shoppingCart || cart).totalQuantity;
  if (Number.isFinite(n)) for (const q of document.querySelectorAll('.sqs-cart-quantity')) q.textContent = n;
  return cart;
}
// the shop's cart as pieces, one { id, size } for each, oldest line first: a line's SKU names the
// product and the size (CR-GINGHAM-DRESS-M: the gingham dress in M)
async function cartPieces() {
  const r = await fetch(`/api/commerce/shopping-cart?crumb=${encodeURIComponent(crumb())}`, { credentials: 'same-origin' });
  if (!r.ok) return [];
  const cart = await r.json();
  const out = [];
  for (const e of (cart.shoppingCart || cart).entries || []) {
    const m = /^CR-(.+?)(?:-(XS|S|M|L|XL))?$/.exec((e.chosenVariant && e.chosenVariant.sku) || '');
    if (m) for (let i = 0; i < e.quantity; i++) out.push({ id: m[1].toLowerCase(), size: m[2] || null });
  }
  return out;
}
// Squarespace's own checkout for this cart (its token comes with the cart)
async function checkoutUrl() {
  const r = await fetch(`/api/commerce/shopping-cart?crumb=${encodeURIComponent(crumb())}`, { credentials: 'same-origin' });
  const cart = r.ok ? await r.json() : null;
  const token = cart && (cart.shoppingCart || cart).cartToken;
  return token ? `/checkout?cartToken=${encodeURIComponent(token)}` : '/cart';
}

// ------------------------------------------------------------------ mount ---
async function mount(el) {
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT@9..144,300..600,50..100&family=Manrope:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&family=Caveat:wght@500&display=swap';
  document.head.append(fonts, Object.assign(document.createElement('style'), { textContent: CSS }));
  el.classList.add('cr');
  el.innerHTML = HTML;
  const head = document.querySelector('#header, header.header');
  if (SECTION) {
    document.body.classList.add('cr-flow');
    SECTION.classList.add('cr-rail');
    if (SECTION.previousElementSibling) SECTION.previousElementSibling.classList.add('cr-before');
    (SECTION.querySelector('.section-background') || SECTION).append(el);
    if (SECTION.querySelector('.sqs-block-html')) el.classList.add('cr-native');
    document.documentElement.style.scrollBehavior = 'smooth';   // Explore glides down to the rail
  } else document.body.classList.add('cr-on');
  // the categories sit under the site's header where it lies over the rail
  if (head && (!SECTION || getComputedStyle(head).position === 'fixed')) el.style.setProperty('--cr-top', `${head.getBoundingClientRect().height + 12}px`);
  const $ = (f) => el.querySelector(`[data-f="${f}"]`);
  const cats = el.querySelector('.cr-cats');

  const { mountRack } = await import('./rack.js');
  const rack = mountRack(el.querySelector('.cr-scene'), { category: el.dataset.category || 'dresses', product: el.dataset.product, scroll: !!SECTION });
  window.rack = rack;

  function markCategory() {
    if (!cats.children.length) {
      cats.replaceChildren(...rack.categories.map((c) => {
        const b = document.createElement('button');
        b.textContent = c.name; b.dataset.id = c.id;
        b.onclick = () => { rack.setCategory(c.id); played(); };
        return b;
      }));
    }
    for (const b of cats.children) b.classList.toggle('on', b.dataset.id === rack.category);
    const on = cats.querySelector('.on');                // keep it in view on a narrow strip
    if (on && cats.scrollWidth > cats.clientWidth) cats.scrollTo({ left: on.offsetLeft - (cats.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
  }
  function showFocus() {
    const p = rack.products[rack.focus];
    if (!p) return;
    $('name').textContent = p.name;
    $('fabric').textContent = p.tag || '';
    $('price').textContent = `$${p.price}`;
    $('count').textContent = `${rack.order.indexOf(rack.focus) + 1} / ${rack.order.length}`;
  }
  const played = () => document.body.classList.add('cr-played');   // they are browsing: a phone drops the headline
  const move = (d) => {
    const i = rack.order.indexOf(rack.focus) + d;
    if (rack.category && i >= 0 && i < rack.order.length) { rack.setFocus(i); played(); }
  };
  // a sideways swipe on the rail moves along it (a tap on a garment still blows on it)
  const scene = el.querySelector('.cr-scene');
  let swipe = null;
  scene.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') swipe = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  scene.addEventListener('pointercancel', () => { swipe = null; });
  scene.addEventListener('pointerup', (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, fast = performance.now() - swipe.t < 700;
    swipe = null;
    if (fast && Math.abs(dx) > 40 && Math.abs(dx) > 1.4 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
  });
  el.addEventListener('rackcategory', markCategory);
  el.addEventListener('rackfocus', showFocus);
  if (rack.category) { markCategory(); showFocus(); }

  // size and how many: a size must be picked first; it is the shopper's, so it stays as they move along
  // the rail; how many goes back to one after each add
  const SIZES = ['XS', 'S', 'M', 'L', 'XL'], MAXQ = 5;
  let size = null, qty = 1, nudged = 0;
  const sizes = $('sizes');
  for (const s of SIZES) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: s });
    b.dataset.size = s;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', 'false');
    b.onclick = () => {
      size = s;
      for (const o of sizes.querySelectorAll('button')) o.setAttribute('aria-checked', String(o === b));
      sizes.classList.remove('need');
      setQty(qty);
    };
    sizes.append(b);
  }
  function setQty(n) {
    qty = Math.max(1, Math.min(MAXQ, n));
    $('qty').textContent = qty;
    $('less').disabled = qty <= 1;
    $('more').disabled = qty >= MAXQ;
    $('add').textContent = qty > 1 ? `Add ${qty} to bag` : 'Add to bag';
  }
  $('less').onclick = () => setQty(qty - 1);
  $('more').onclick = () => setQty(qty + 1);
  setQty(1);
  const tagButtons = (on) => { for (const b of el.querySelectorAll('.cr-tag button')) b.disabled = on; if (!on) setQty(qty); };

  $('add').onclick = async () => {
    if (!size) {                                       // which size? the sizes ask
      sizes.classList.remove('need');
      void sizes.offsetWidth;                          // (to play the nudge again)
      sizes.classList.add('need');
      $('add').textContent = 'Pick a size';
      clearTimeout(nudged);
      nudged = setTimeout(() => { if (!size) setQty(qty); }, 1600);
      return;
    }
    tagButtons(true);
    played();
    const id = rack.focus, n0 = qty;
    document.body.classList.add('cr-adding');
    try {
      const n = await rack.addToBag({ size, qty: n0 });    // folded and put in one by one
      if (n) qty = 1;
      if (n && SQS) await addToCart(id, n, size).catch((e) => console.warn('cloth room: not added to the cart', e));
    } finally {
      tagButtons(false);
      setTimeout(() => { if (!$('add').disabled) document.body.classList.remove('cr-adding'); }, 1700);   // the bag goes down
    }
  };
  el.addEventListener('rackbag', (e) => { $('checkout').hidden = !e.detail.count; });

  // The bag holds what the shop's cart holds (filled on another visit, page or tab), and a Checkout
  // from the cart page arrives with WRAP_ASKED: the same wrap and label, once the rail is lit, then payment
  const wrapAsked = WRAP_ASKED;
  const railLit = () => new Promise((res) => { const f = () => (rack.stats().litMs !== null ? res() : setTimeout(f, 150)); f(); });
  if (SQS) {
    cartPieces().then((list) => rack.restoreBag(list))
      .then(() => {
        if (!wrapAsked) return;
        if (!rack.bagCount) { wrapTaken(); return; }
        return railLit().then(() => { wrapTaken(); return checkout(); });
      })
      .catch((e) => console.warn('cloth room: the bag could not be filled from the cart', e));
  }

  // the label: once the bag is wrapped, the shopper writes their delivery details on it; the writing is
  // drawn on the bag (the inputs are unseen, over its lines, and carry the usual autofill names so the
  // browser can offer the same details again on Squarespace's checkout, which cannot be prefilled)
  const form = $('labelUI'), ins = [...form.querySelectorAll('.lab-in')];
  const HINT = matchMedia('(pointer: coarse)').matches ? 'Tap the label to write your delivery details' : 'Write your delivery details on the label';
  function placeLabel() {
    const r = rack.labelLines();
    ins.forEach((inp, i) => Object.assign(inp.style, { left: `${r.lines[i].x}px`, top: `${r.lines[i].y}px`, width: `${r.lines[i].w}px`, height: `${r.lines[i].h}px` }));
    Object.assign($('labDone').style, { left: `${r.box.x + r.box.w / 2}px`, top: `${r.box.y + r.box.h + 16}px` });
    Object.assign($('labHint').style, { left: `${r.box.x + r.box.w / 2}px`, top: `${r.box.y + r.box.h + 16 + $('labDone').offsetHeight + 14}px` });
  }
  function writeLabel() {
    const a = ins.indexOf(document.activeElement);
    rack.writeLabel(ins.map((i) => i.value), a, a >= 0 ? ins[a].selectionStart : 0);
  }
  for (const inp of ins) for (const ev of ['input', 'focus', 'blur', 'keyup', 'pointerup']) inp.addEventListener(ev, writeLabel);
  for (const inp of ins) inp.addEventListener('input', () => { $('labHint').textContent = HINT; });   // a nudge goes once they write
  document.addEventListener('selectionchange', () => { if (ins.includes(document.activeElement)) writeLabel(); });
  // Enter goes to the next line; on the last, or with the button, the label is checked and done
  ins.forEach((inp, i) => inp.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (i < ins.length - 1) ins[i + 1].focus(); else form.requestSubmit();
  }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const missing = ins.find((i) => i.name !== 'pin' && !i.value.trim());
    if (missing) { $('labHint').textContent = `Add your ${missing.getAttribute('aria-label').toLowerCase()}`; missing.focus(); return; }
    form.hidden = true;
    document.body.classList.remove('cr-kb');
    rack.labelDone();
  });
  // while it is written on, the inputs follow the label every frame (it glides, the window may change),
  // and on a phone the label rises into the part of the screen the keyboard leaves free
  const vv = window.visualViewport;
  function keyboard() {
    if (!vv || form.hidden) return;
    const covered = innerHeight - (vv.height + vv.offsetTop);
    document.body.classList.toggle('cr-kb', covered > 80);
    const middle = vv.offsetTop + (vv.height - 64) / 2;    // room for the button under the label
    rack.labelShift(covered > 80 ? 1 - (2 * middle) / innerHeight : 0);
  }
  if (vv) { vv.addEventListener('resize', keyboard); vv.addEventListener('scroll', keyboard); }
  function follow() {
    if (form.hidden) return;
    placeLabel();
    requestAnimationFrame(follow);
  }
  el.addEventListener('racklabel', () => {
    for (const i of ins) i.value = '';
    $('labHint').textContent = HINT;
    form.hidden = false;
    follow();
    keyboard();
    ins[0].focus();
    writeLabel();
  });

  // checkout: the page steps aside while the bag is wrapped, labelled and handed over; then (on
  // Squarespace) its own checkout takes delivery and payment
  async function checkout() {
    if (!rack.bagCount) return;
    for (const f of ['add', 'checkout']) $(f).disabled = true;
    if (SECTION) scrollTo({ top: SECTION.getBoundingClientRect().top + scrollY, behavior: 'instant' });   // the rail square in the window
    document.body.classList.add('cr-wrapping');
    let ok = false;
    try {
      ok = await rack.checkout();
      if (ok) {
        const name = ins[0].value.trim();
        $('thanksT').textContent = name ? `Wrapped for ${name}` : 'Wrapped';
        el.querySelector('.cr-thanks').classList.add('on');
        if (SQS) {
          const url = checkoutUrl().catch(() => '/cart');
          setTimeout(async () => { location.href = await url; }, 1400);
        }
        else setTimeout(() => { el.querySelector('.cr-thanks').classList.remove('on'); document.body.classList.remove('cr-wrapping'); }, 2600);
      }
    } finally {
      if (!ok) document.body.classList.remove('cr-wrapping');
      for (const f of ['add', 'checkout']) $(f).disabled = false;
    }
  }
  $('checkout').onclick = checkout;
  $('prev').onclick = () => move(-1);
  $('next').onclick = () => move(1);
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    if (e.key === 'ArrowLeft') move(-1);
    if (e.key === 'ArrowRight') move(1);
  });
}

// (also in the editor's preview, so the page can be checked there; it steps aside while a page is
// being edited: see the sqs-edit-mode-active rules)
if (root) mount(root);

// Every Checkout goes through the wrap: the cart page's (a link to /commerce/goto-checkout) leaves the
// note and opens the rail page, which fills its bag from the cart and plays the same wrap and label,
// then payment
const RAIL = '/rail';
if (SQS && !root) {
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href*="goto-checkout"]');
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    try { sessionStorage.setItem('cr-wrap', String(Date.now())); } catch (err) { /* no note: the rail opens with its bag filled */ }
    location.href = RAIL;   // (no #wrap: with one, the editor's preview loads the page twice and the second has no note)
  }, true);
  // the empty cart's "Continue Shopping" (to the home page) and a product page's "Shop" crumb (to the
  // grid, hidden from the menus) open the rail; set as they are pressed or focused, so a new tab gets it too
  const toRail = (e) => {
    const a = e.target.closest && e.target.closest('#sqs-cart-root a[href="/"], a[href="/shop"]');
    if (a) a.href = RAIL;
  };
  for (const ev of ['pointerdown', 'focusin']) document.addEventListener(ev, toRail, true);
}
