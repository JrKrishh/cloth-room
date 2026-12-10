# Cloth Room

A clothing shop where every garment hangs on a rail as a live cloth simulation (three.js), cut from a
flat product photo. Pull a sleeve, flick a hem, fold it into the bag, have it gift-wrapped, and pay
at the counter (a tap on the bag takes the pieces out again to change the order).

- `rack.html`: the night rack on its own page.
- `site.js`: the same rack, its controls and the gift-wrap checkout for a Squarespace page. Header
  injection: `<script type="module" src="https://jrkrishh.github.io/cloth-room/site.js"></script>`;
  a Code Block: `<div id="cloth-room" data-category="dresses"></div>`. On Squarespace, Add to bag
  also adds the product to the store's cart (products live at `/shop/p/<catalog id>`), and Checkout
  hands over to Squarespace's own checkout.
- `rack.js` (scene, rail, film pass), `garment.js` (cloth and catalog), `bag.js` (fold, bag, wrap,
  label, the cash counter and its customer display, changing the order there).
- `assets/catalog.json`, `assets/garments/` (outline + texture per garment), `assets/shop/`
  (product photos). Photo credits: `assets/CREDITS.md`.
- Code loaded from jsDelivr: three.js 0.170 (MIT), and qrcode-generator 1.4.4 by Kazuhiko Arase (MIT)
  for the QR code on the counter's display.
