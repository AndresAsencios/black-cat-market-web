import { photos } from './product-catalog.js';
import { cartSubtotal, displayPrice, selectPhoto } from './storefront.js';
import { templateBuilder } from './template-builder.js';

export function closeCartPreview(restoreFocus = false) {
    const panel = document.getElementById('cart-preview');
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    const toggle = document.querySelector('.cart-preview-toggle');
    toggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) toggle.focus();
}

export async function renderCartPreview(cart) {
    const panel = document.getElementById('cart-preview');
    if (!panel || panel.hidden) return;
    const manifest = await photos;
    const current = () => panel.isConnected && !panel.hidden;
    if (!current()) return;
    const items =
        cart?.items.map(({ product, quantity }) => ({
            ...product,
            quantity,
            imageUrl: selectPhoto(manifest, product.imageUrl),
        })) ?? [];
    await templateBuilder.build(
        'cart-preview',
        {
            items,
            itemsAvailable: items.length > 0,
            subtotal: cart ? displayPrice(cartSubtotal(cart.items)) : '',
            message: cart ? 'Your shopping bag is empty.' : 'Cart unavailable. Open the cart to try again.',
        },
        panel.id,
        current,
    );
}

export function openCartPreview(toggle, cart) {
    const panel = document.getElementById('cart-preview');
    if (!panel.hidden) {
        closeCartPreview();
        return;
    }
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    renderCartPreview(cart);
}
