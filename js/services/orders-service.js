import { api } from '../config.js';
import { displayPrice } from '../storefront.js';
import { templateBuilder } from '../template-builder.js';
import { cartService } from './shoppingcart-service.js';
import { profileService } from './profile-service.js';
import { userService } from './user-service.js';
import { celebrateOrder } from '../mascot-feedback.js';

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });
const validId = id => Number.isInteger(id) && id > 0 && id <= 2147483647;

function orderView(order) {
    const date = new Date(order.date);
    return { ...order, displayDate: Number.isNaN(date.getTime()) ? '' : dateFormat.format(date) };
}

class OrdersService {
    confirmation = null;
    celebration = null;

    async openCheckout(current, onPlaced) {
        try {
            const cart = await cartService.loadCart();
            if (!current()) return;
            if (!cart) throw new Error('Cart unavailable');
            const profile = cart.quantity ? await profileService.read() : {};
            if (!profile) throw new Error('Profile unavailable');
            await this.renderCheckout(cart, profile, current, onPlaced);
        } catch {
            if (current()) await templateBuilder.build('checkout', { failed: true }, 'main', current);
        }
    }

    async renderCheckout(cart, profile, current, onPlaced, changed = false) {
        if (!current()) return;
        const items = cart.items.map(({ product, quantity, lineTotal }) => ({
            ...product,
            quantity,
            unitPrice: displayPrice(product.price),
            lineTotal: displayPrice(lineTotal ?? product.price * quantity),
        }));
        const data = {
            ...profile,
            changed,
            items,
            hasItems: items.length > 0,
            total: displayPrice(cart.total),
        };
        if (!(await templateBuilder.build('checkout', data, 'main', current)) || !data.hasItems) return;
        document.getElementById('checkout-form').addEventListener('submit', event => {
            event.preventDefault();
            this.placeOrder(event.currentTarget, cart, current, onPlaced);
        });
    }

    async placeOrder(form, reviewedCart, current, onPlaced) {
        const button = form.querySelector('[type="submit"]');
        if (button.disabled || !current()) return;
        const status = form.querySelector('[role="alert"]');
        status.textContent = '';
        const shipping = Object.fromEntries(
            [...new FormData(form)].map(([key, value]) => [key, value.trim()]),
        );
        if (Object.values(shipping).some(value => !value)) {
            status.textContent = 'Complete all shipping address fields.';
            form.elements[Object.keys(shipping).find(key => !shipping[key])].focus();
            return;
        }

        button.disabled = true;
        form.setAttribute('aria-busy', 'true');
        let submitting = false;
        let uncertain = false;
        const session = userService.session;
        try {
            const result = await cartService.checkout(reviewedCart, async () => {
                if (!current()) return;
                if (!(await profileService.save(shipping)) || !current()) return;
                submitting = true;
                const response = await userService.protectedRequest('post', '/orders');
                if (!response) return;
                if (response.status !== 201 || !validId(response.data?.orderId)) {
                    throw new Error('Order receipt unavailable');
                }
                return response.data;
            });
            if (session !== userService.session) return;
            if (result?.order) {
                this.confirmation = { session, order: result.order };
                if (current()) {
                    this.celebration = result.order.orderId;
                    onPlaced(result.order.orderId);
                }
            } else if (current() && result?.cart) {
                await this.renderCheckout(result.cart, shipping, current, onPlaced, true);
            } else if (current()) {
                status.textContent = 'Could not complete checkout. Please try again.';
            }
        } catch (error) {
            if (!current()) return;
            const code = error.response?.status;
            uncertain = submitting && (!code || code >= 500);
            if (uncertain) {
                status.textContent =
                    'We could not confirm your order. Check Order History before trying again.';
            } else if (submitting) {
                status.textContent =
                    'Could not place your order. Review your shipping address and cart, then try again.';
            } else {
                status.textContent =
                    'Could not verify the cart or save shipping information. Please try again.';
            }
        } finally {
            button.disabled = uncertain;
            form.removeAttribute('aria-busy');
        }
    }

    async showHistory(current) {
        try {
            const response = await userService.protectedRequest('get', '/orders');
            if (!current()) return;
            if (!Array.isArray(response?.data)) throw new Error('Order history unavailable');
            const orders = response.data.map(orderView);
            await templateBuilder.build('order-history', { orders }, 'main', current);
        } catch {
            if (current()) await templateBuilder.build('order-history', { failed: true }, 'main', current);
        }
    }

    async showOrder(id, confirming, current) {
        const session = userService.session;
        const recent = this.confirmation;
        const confirmed = confirming && recent?.session === session && recent.order.orderId === id;
        const celebrates = confirmed && this.celebration === id;
        if (celebrates) this.celebration = null;
        try {
            if (!validId(id)) {
                await this.orderFailure(current, true);
                return;
            }
            if (confirmed) {
                const rendered = await templateBuilder.build(
                    'order-confirmation',
                    orderView(recent.order),
                    'main',
                    current,
                );
                if (!rendered || !current()) return;
                if (celebrates) celebrateOrder(document.querySelector('.confirmation-art'));
            }
            const response = await userService.protectedRequest('get', '/orders/' + id);
            if (!current() || session !== userService.session) return;
            const details = response?.data;
            if (
                details?.order?.orderId !== id ||
                !Array.isArray(details.lineItems) ||
                details.total == null
            ) {
                throw new Error('Order details unavailable');
            }
            const order = { ...orderView(details.order), total: displayPrice(details.total) };
            if (confirmed) {
                const total = document.getElementById('confirmation-total');
                total.textContent = order.total;
                total.hidden = false;
                return;
            }
            if (confirming) {
                await templateBuilder.build('order-confirmation', order, 'main', current);
                return;
            }
            const catalog = await api
                .get('/products')
                .then(({ data }) => data)
                .catch(() => []);
            if (!current() || session !== userService.session) return;
            const names = new Map(
                (Array.isArray(catalog) ? catalog : []).map(product => [product.productId, product.name]),
            );
            const items = details.lineItems.map(item => ({
                ...item,
                name: names.get(item.productId) ?? 'Product #' + item.productId,
                unitPrice: displayPrice(item.salesPrice),
                lineTotal: displayPrice(
                    (Math.round(item.salesPrice * 100) * item.quantity - Math.round(item.discount * 100)) /
                        100,
                ),
            }));
            await templateBuilder.build('order-detail', { ...order, items }, 'main', current);
        } catch (error) {
            if (!confirmed && current() && session === userService.session) {
                await this.orderFailure(current, error.response?.status === 404);
            }
        }
    }

    orderFailure(current, missing) {
        return templateBuilder.build('order-detail', { failed: true, missing }, 'main', current);
    }
}

export const ordersService = new OrdersService();
