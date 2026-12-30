# Black Cat Market — supporting assets v1

Copy the nested public/images/icons folder contents into the existing public/images/icons directory (create it if absent), and copy the two new SVG files from public/images/brand into your existing public/images/brand folder. Keep the existing logo, hero images, product photos, and current placeholder intact until UI integration. Place this guide at the project root if desired.

## Category mapping

The live API returned the following names and IDs:

- 1 — Fresh Produce → /images/icons/category-fresh-produce.svg
- 2 — Dairy & Eggs → /images/icons/category-dairy-eggs.svg
- 3 — Pantry Staples → /images/icons/category-pantry-staples.svg

Prefer mapping by normalized category name with a generic fallback because database category IDs may differ after reseeding. Render actual categories returned by the API, not a fixed list.

- All groceries (UI-only filter) and unknown categories → /images/icons/category-all.svg
- Cart → /images/icons/cart-paw.svg
- Bag prop → /images/brand/grocery-bag.svg
- Missing product picture → /images/brand/product-placeholder.svg

All icons are designed for a dark backdrop. Use accessible HTML labels for controls; decorative icons adjacent to text should have empty alt text. The grocery bag is a static reusable SVG, not an animated character. The new placeholder is intentionally separate from the current no-image.jpg until the integration phase.

No source code, API, dependencies or existing images are modified by this asset pack.
