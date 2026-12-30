import { photos, showImageDetailForm } from '../product-images.js';
import { displayPrice, selectPhoto, summarizeCart } from '../storefront.js';
import { templateBuilder, notify } from '../template-builder.js';
import { userService } from './user-service.js';

class ShoppingCartService {
    constructor() {
        this.reset();
    }

    reset() {
        this.cart = null;
        this.pending = Promise.resolve();
        this.currentPage = null;
    }

    // Preserve click order, including reads queued between writes.
    enqueue(method, url, data, failure) {
        const session = userService.session;
        this.pending = this.pending
            .then(async () => {
                if (!session || session !== userService.session) return;
                const response = await userService.protectedRequest(method, url, data);
                if (!response || session !== userService.session) return;
                this.cart = summarizeCart(response.data);
                this.updateCartDisplay();
                await this.renderCart();
            })
            .catch(() => {
                if (session === userService.session) notify(failure);
            });
        return this.pending;
    }

    loadCart() {
        return this.enqueue('get', '/cart', undefined, 'Could not load your cart.');
    }

    addToCart(id) {
        if (!Number.isSafeInteger(id) || id < 1) return;
        return this.enqueue(
            'post',
            `/cart/products/${id}`,
            {},
            'Could not add this product. Check your cart.',
        );
    }

    clearCart() {
        return this.enqueue('delete', '/cart', undefined, 'Could not clear your cart. Please try again.');
    }

    loadCartPage(current) {
        this.currentPage = current;
        return this.loadCart();
    }

    async renderCart() {
        const current = this.currentPage;
        if (!current?.()) return;
        const manifest = await photos;
        if (!current()) return;
        const items = this.cart.items.map(({ product, quantity }) => ({
            ...product,
            quantity,
            displayPrice: displayPrice(product.price),
            imageUrl: selectPhoto(manifest, product.imageUrl),
        }));
        if (await templateBuilder.build('cart', { items, total: this.cart.total }, 'main', current)) {
            document.querySelectorAll('.cart-item img').forEach(image => {
                image
                    .closest('button')
                    .addEventListener('click', () => showImageDetailForm(image.alt, image.src));
            });
        }
    }

    updateCartDisplay() {
        const counter = document.getElementById('cart-items');
        if (counter && this.cart) {
            counter.textContent = this.cart.quantity;
        }
    }
}

export const cartService = new ShoppingCartService();
