import { photos, showImageDetailForm } from '../product-images.js';
import {
    cartSubtotal,
    displayPrice,
    placeholder,
    productView,
    selectPhoto,
    summarizeCart,
} from '../storefront.js';
import { templateBuilder, notify } from '../template-builder.js';
import { userService } from './user-service.js';
import { dismissMascotNotice, mascotViewRevision, showCartFeedback } from '../mascot-feedback.js';
import { renderCartPreview } from '../cart-preview.js';

const maxQuantity = 2147483647;

function cartSnapshot(cart) {
    return JSON.stringify([
        cart.total,
        cart.items
            .map(({ product, quantity, lineTotal }) => [
                product.productId,
                product.price,
                quantity,
                lineTotal,
            ])
            .sort((a, b) => a[0] - b[0]),
    ]);
}

class ShoppingCartService {
    constructor() {
        this.reset();
    }

    reset() {
        this.cart = null;
        this.pending = Promise.resolve();
        this.currentPage = null;
        this.checkoutSession = null;
    }

    // Preserve click order, including reads queued between writes.
    runInOrder(task) {
        const session = userService.session;
        const result = this.pending.then(() => {
            if (session && session === userService.session) return task(session);
        });
        this.pending = result.catch(() => {});
        return result;
    }

    acceptCart(data) {
        this.cart = summarizeCart(data);
        this.updateCartDisplay();
        renderCartPreview(this.cart);
        return this.cart;
    }

    enqueue(method, url, data, failure, { success, page, addition } = {}) {
        if (method !== 'get' && this.checkoutSession && this.checkoutSession === userService.session) {
            notify('Please wait while your order is being placed.');
            return;
        }
        const view = mascotViewRevision();
        return this.runInOrder(async session => {
            try {
                const payload = typeof data === 'function' ? data() : data;
                if (payload === null) return false;
                if (addition?.stock != null) {
                    const alreadyInCart =
                        this.cart?.items.find(item => item.product.productId === addition.id)?.quantity ?? 0;
                    if (Number(alreadyInCart) + addition.quantity > addition.stock) {
                        notify('That quantity exceeds the available stock.');
                        return false;
                    }
                }
                const response = await userService.protectedRequest(method, url, payload);
                if (session !== userService.session) return false;
                if (!response) {
                    if (addition && view === mascotViewRevision()) dismissMascotNotice();
                    if (page?.()) await this.renderCartFailure(page);
                    return false;
                }
                const before = this.cart?.quantity;
                let cart = this.acceptCart(response.data);
                if (addition?.quantity > 1) {
                    const line = cart.items.find(item => item.product.productId === addition.id);
                    try {
                        if (!line) throw new Error('Product missing from confirmed cart');
                        const updated = await userService.protectedRequest('put', url, {
                            quantity: Number(line.quantity) + addition.quantity - 1,
                        });
                        if (session !== userService.session) return false;
                        if (!updated) throw new Error('Quantity update not confirmed');
                        cart = this.acceptCart(updated.data);
                    } catch {
                        if (session === userService.session) {
                            if (view === mascotViewRevision()) dismissMascotNotice();
                            notify('Only one item was confirmed. Check your cart before trying again.');
                            await this.renderCart();
                        }
                        return false;
                    }
                }
                if (success) {
                    dismissMascotNotice();
                    notify(success, true, 'status');
                }
                if (view === mascotViewRevision() && (addition || method === 'put')) {
                    const product =
                        addition && cart.items.find(item => item.product.productId === addition.id)?.product;
                    showCartFeedback({
                        before,
                        after: cart.quantity,
                        username: session.username,
                        product,
                        photo: addition?.photo ?? placeholder,
                        dialog: addition?.dialog,
                    });
                }
                await this.renderCart();
                return cart;
            } catch {
                if (session !== userService.session) return false;
                if (addition && view === mascotViewRevision()) dismissMascotNotice();
                if (page?.()) await this.renderCartFailure(page);
                else notify(failure);
                return false;
            }
        });
    }

    async checkout(reviewedCart, placeOrder) {
        const session = userService.session;
        if (!session || this.checkoutSession === session) return;
        this.checkoutSession = session;
        try {
            return await this.runInOrder(async () => {
                const response = await userService.protectedRequest('get', '/cart');
                if (!response || session !== userService.session) return;
                const cart = this.acceptCart(response.data);
                if (!cart.quantity || cartSnapshot(cart) !== cartSnapshot(reviewedCart)) return { cart };
                const order = await placeOrder();
                if (!order || session !== userService.session) return;
                try {
                    const refreshed = await userService.protectedRequest('get', '/cart');
                    if (refreshed && session === userService.session) {
                        this.acceptCart(refreshed.data);
                        await this.renderCart();
                    }
                } catch {
                    if (session === userService.session) notify('Order placed. Could not refresh your cart.');
                }
                if (session === userService.session) return { order };
            });
        } finally {
            if (this.checkoutSession === session) this.checkoutSession = null;
        }
    }

    loadCart(page) {
        return this.enqueue('get', '/cart', undefined, 'Could not load your cart.', { page });
    }

    addToCart(id, { dialog, photo, quantity = 1, stock } = {}) {
        if (!Number.isSafeInteger(id) || id < 1) return;
        if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 20) return;
        return this.enqueue(
            'post',
            `/cart/products/${id}`,
            undefined,
            'Could not add this product. Check your cart.',
            { addition: { id, dialog, photo, quantity, stock } },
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
