import { photos, showImageDetailForm } from '../product-images.js';
import { cartSubtotal, displayPrice, productView, selectPhoto, summarizeCart } from '../storefront.js';
import { templateBuilder, notify } from '../template-builder.js';
import { userService } from './user-service.js';

const maxQuantity = 2147483647;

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
    enqueue(method, url, data, failure, { success, page } = {}) {
        const session = userService.session;
        this.pending = this.pending.then(async () => {
            if (!session || session !== userService.session) return false;
            try {
                const payload = typeof data === 'function' ? data() : data;
                if (payload === null) return false;
                const response = await userService.protectedRequest(method, url, payload);
                if (session !== userService.session) return false;
                if (!response) {
                    if (page?.()) await this.renderCartFailure(page);
                    return false;
                }
                this.cart = summarizeCart(response.data);
                this.updateCartDisplay();
                if (success) notify(success, true, 'status');
                await this.renderCart();
                return true;
            } catch {
                if (session !== userService.session) return false;
                if (page?.()) await this.renderCartFailure(page);
                else notify(failure);
                return false;
            }
        });
        return this.pending;
    }

    loadCart(page) {
        return this.enqueue('get', '/cart', undefined, 'Could not load your cart.', { page });
    }

    addToCart(id) {
        if (!Number.isSafeInteger(id) || id < 1) return;
        return this.enqueue(
            'post',
            `/cart/products/${id}`,
            undefined,
            'Could not add this product. Check your cart.',
            { success: 'Added to your cart.' },
        );
    }

    changeQuantity(id, step) {
        if (!Number.isSafeInteger(id) || id < 1 || ![-1, 1].includes(step)) return;
        return this.enqueue(
            'put',
            `/cart/products/${id}`,
            () => {
                const item = this.cart?.items.find(({ product }) => product.productId === id);
                if (!item || (step === 1 && item.product.stock === 0)) return null;
                const quantity = Number(item.quantity) + step;
                return quantity >= 1 && quantity <= maxQuantity ? { quantity } : null;
            },
            'Could not update the quantity. Please try again.',
        );
    }

    removeItem(id) {
        if (!Number.isSafeInteger(id) || id < 1) return;
        return this.enqueue(
            'delete',
            `/cart/products/${id}`,
            () => (this.cart?.items.some(({ product }) => product.productId === id) ? undefined : null),
            'Could not remove this item. Please try again.',
            { success: 'Item removed from your cart.' },
        );
    }

    clearCart() {
        return this.enqueue('delete', '/cart', undefined, 'Could not clear your cart. Please try again.');
    }

    loadCartPage(current) {
        this.currentPage = current;
        return this.loadCart(current);
    }

    renderCartFailure(current) {
        return templateBuilder.build('cart', { failed: true }, 'main', current);
    }

    async renderCart() {
        const current = this.currentPage;
        if (!current?.()) return;
        const manifest = await photos;
        if (!current()) return;
        const items = this.cart.items.map(({ product, quantity, lineTotal }) => {
            const view = productView(product, selectPhoto(manifest, product.imageUrl));
            return {
                ...view,
                quantity,
                lineTotal: displayPrice(lineTotal ?? product.price * quantity),
                canDecrease: quantity > 1,
                canIncrease: !view.unavailable && quantity < maxQuantity,
            };
        });
        const active = document.activeElement;
        const removeControls = '[data-action="removeItem"]';
        const removeIndex = [...document.querySelectorAll(removeControls)].indexOf(active);
        const data = {
            items,
            hasItems: items.length > 0,
            quantity: this.cart.quantity,
            subtotal: displayPrice(cartSubtotal(this.cart.items)),
            total: displayPrice(this.cart.total),
        };
        if (!(await templateBuilder.build('cart', data, 'main', current))) return;
        document.querySelectorAll('.cart-item .photo').forEach((button, index) => {
            button.addEventListener('click', async () => {
                const item = items[index];
                const dialog = await showImageDetailForm(item, button.firstElementChild.src);
                dialog?.addEventListener(
                    'close',
                    () => {
                        if (!button.isConnected && current() && document.activeElement === document.body) {
                            document
                                .querySelector(`.cart-item .photo[data-product-id="${item.productId}"]`)
                                ?.focus({ preventScroll: true });
                        }
                    },
                    { once: true },
                );
            });
        });
        if (!active.isConnected && document.activeElement === document.body && active.dataset.step) {
            const controls = [...document.querySelectorAll('[data-action="changeQuantity"]:enabled')];
            const sameLine = controls.filter(button => button.dataset.productId === active.dataset.productId);
            const next = sameLine.find(button => button.dataset.step === active.dataset.step) ?? sameLine[0];
            next?.focus({ preventScroll: true });
        }
        if (removeIndex >= 0 && !active.isConnected && document.activeElement === document.body) {
            const remaining = [...document.querySelectorAll(removeControls)];
            const sameLine = remaining.find(button => button.dataset.productId === active.dataset.productId);
            const next = sameLine ?? remaining[Math.min(removeIndex, remaining.length - 1)];
            (next ?? document.getElementById('cart-title')).focus({ preventScroll: true });
        }
        if (
            active.dataset.action === 'requestClearCart' &&
            !items.length &&
            document.activeElement === document.body
        ) {
            document.getElementById('cart-title').focus({ preventScroll: true });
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
