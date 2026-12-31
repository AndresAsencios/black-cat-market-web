import { expect } from '@playwright/test';
import { accountAction, juice, signIn, test } from './store.js';

const shipping = { address: '12 Maple Lane', city: 'Portland', state: 'OR', zip: '97201' };

async function openCheckout(page) {
    await page.goto('/');
    await signIn(page);
    await page.locator('.add-button button').first().click();
    await expect(page.locator('#cart-items')).toHaveText('1');
    await page.getByRole('button', { name: /View Cart/ }).click();
    await page.getByRole('link', { name: 'Proceed to checkout' }).click();
    await expect(page.getByRole('heading', { name: 'Shipping address' })).toBeVisible();
}

async function fillShipping(page) {
    for (const [name, value] of Object.entries(shipping)) {
        await page.locator('#checkout-form [name="' + name + '"]').fill(value);
    }
}

test('registration validates entries, reports server rejection and returns to login', async ({
    page,
    store,
}) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'login' }).click();
    await page.getByRole('link', { name: 'Create account' }).click();
    const dialog = page.getByRole('dialog', { name: 'Create account' });
    const button = dialog.getByRole('button', { name: 'Create account' });
    await dialog.getByLabel('Username').fill('alpha');
    await dialog.getByLabel('Password', { exact: true }).fill('fixture');
    await dialog.getByLabel('Confirm password').fill('different');
    await button.click();
    await expect(dialog.getByRole('alert')).toHaveText('Passwords must match.');
    await expect(dialog.getByLabel('Confirm password')).toBeFocused();
    expect(store.registrations).toHaveLength(0);
    await dialog.getByLabel('Confirm password').fill('fixture');
    await button.click();
    await expect(dialog.getByRole('alert')).toContainText('different username');

    await dialog.getByLabel('Username').fill('new-customer');
    await button.evaluate(element => {
        element.click();
        element.click();
    });
    const login = page.getByRole('dialog', { name: 'Login' });
    await expect(login.getByRole('status')).toContainText('Account created');
    await expect(login.getByLabel('Username')).toHaveValue('new-customer');
    await expect(login.getByLabel('Password')).toBeFocused();
    expect(store.registrations).toEqual([
        { username: 'alpha', role: 'ROLE_USER' },
        { username: 'new-customer', role: 'ROLE_USER' },
    ]);
    await login.getByLabel('Password').fill('fixture');
    await login.getByRole('button', { name: 'Login' }).click();
    await expect(page.locator('#header-user')).toContainText('new-customer');
});

test('checkout validates shipping, places one order and restores confirmation and history', async ({
    page,
    store,
}, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openCheckout(page);
    await expect(page.locator('.checkout-summary')).toContainText('$3.25');
    const button = page.getByRole('button', { name: 'Place order' });
    await button.click();
    await expect(page.locator('#checkout-form [name="address"]')).toBeFocused();
    expect(store.requests).not.toContain('PUT /profile');
    expect(store.requests).not.toContain('POST /orders');
    await fillShipping(page);
    await page.screenshot({ path: testInfo.outputPath('desktop-checkout.png') });

    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    await page.route(/\/orders$/, async route => {
        if (route.request().method() !== 'POST') return route.fallback();
        started.resolve();
        await release.promise;
        await route.fallback();
    });
    await button.evaluate(element => {
        element.click();
        element.click();
    });
    await started.promise;
    try {
        await expect(button).toBeDisabled();
        const profileWrite = store.requests.lastIndexOf('PUT /profile');
        expect(profileWrite).toBeGreaterThan(store.requests.lastIndexOf('GET /cart'));
    } finally {
        release.resolve();
    }

    await expect(page).toHaveURL(/#confirmation\/42$/);
    await expect(page.getByRole('heading', { name: 'Your groceries are in good paws.' })).toBeVisible();
    await expect(page.locator('.order-confirmation')).toContainText('Order #42');
    await expect(page.locator('#confirmation-total')).toHaveText('$3.25');
    await expect(page.locator('.order-confirmation img')).toHaveAttribute(
        'src',
        '/images/illustrations/order-confirmation.png',
    );
    await expect(page.locator('#cart-items')).toHaveText('0');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    expect(store.requests.filter(request => request === 'POST /orders')).toHaveLength(1);
    expect(store.requests.slice(store.requests.indexOf('POST /orders') + 1)).toContain('GET /cart');
    await page.screenshot({ path: testInfo.outputPath('desktop-confirmation.png') });
    await page.reload();
    await expect(page.locator('.order-confirmation')).toContainText('$3.25');
    store.products = [{ ...juice, price: 20 }];
    await page.getByRole('link', { name: 'View order' }).click();
    await expect(page.locator('.order-detail')).toContainText('Juice');
    await expect(page.locator('.order-detail')).toContainText('1 × $3.25');
    await expect(page.locator('.order-detail')).toContainText(shipping.address);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Order #42' })).toBeVisible();
    await page.locator('#main').getByRole('link', { name: 'Order History' }).click();
    await expect(page.getByRole('link', { name: 'View order #42' })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('desktop-order-history.png') });
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Order #42' })).toBeVisible();
    await page.goForward();
    await expect(page.getByRole('heading', { name: 'Order History' })).toBeVisible();
});

test('checkout preserves the cart on profile and order errors and supports retry', async ({
    page,
    store,
}) => {
    await openCheckout(page);
    await fillShipping(page);
    const button = page.getByRole('button', { name: 'Place order' });
    store.profileStatus = 503;
    await button.click();
    await expect(page.locator('#checkout-form [role="alert"]')).toContainText('save shipping');
    expect(store.requests).not.toContain('POST /orders');
    store.profileStatus = 200;
    store.checkoutStatus = 400;
    await button.click();
    await expect(page.locator('#checkout-form [role="alert"]')).toContainText('Could not place your order');
    await expect(page.locator('#cart-items')).toHaveText('1');
    await expect(page.locator('.checkout-summary')).toContainText('$3.25');
    await expect(page.locator('.order-confirmation')).toHaveCount(0);
    store.checkoutStatus = 503;
    await button.click();
    await expect(page.locator('#checkout-form [role="alert"]')).toContainText('Check Order History');
    await expect(button).toBeDisabled();
    await expect(page.locator('#cart-items')).toHaveText('1');
    await page.getByRole('link', { name: 'View order history' }).click();
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
    await page.goBack();
    await expect(page.getByLabel('Street address')).toHaveValue(shipping.address);
    store.checkoutStatus = 201;
    await button.click();
    await expect(page.locator('.order-confirmation')).toContainText('Order #42');
});

test('checkout requires a second review when the cart changes before submission', async ({ page, store }) => {
    await openCheckout(page);
    await fillShipping(page);
    const item = { product: juice, quantity: 2, lineTotal: 6.5 };
    await page.route(/\/cart$/, route => route.fulfill({ json: { items: { 1: item }, total: 6.5 } }), {
        times: 1,
    });
    await page.getByRole('button', { name: 'Place order' }).click();
    await expect(page.locator('#checkout-form [role="alert"]')).toContainText('Your cart changed');
    await expect(page.locator('.checkout-summary')).toContainText('$6.50');
    await expect(page.locator('#cart-items')).toHaveText('2');
    await expect(page.getByLabel('Street address')).toHaveValue(shipping.address);
    expect(store.requests).not.toContain('POST /orders');
});

test('private order routes are gated and order history isolates customers', async ({ page, store }) => {
    await page.goto('/#orders/42');
    await expect(page.getByRole('heading', { name: 'Sign in to view your orders' })).toBeVisible();
    expect(store.requests).not.toContain('GET /orders/42');
    await signIn(page, 'beta');
    await expect(page.getByRole('alert')).toContainText('This order is unavailable.');
    store.ordersStatus = 503;
    await page.locator('#main').getByRole('link', { name: 'Order History' }).click();
    await expect(page.getByRole('alert')).toContainText('Could not load your orders.');
    store.ordersStatus = 200;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
    await accountAction(page, 'Logout');

    await openCheckout(page);
    await fillShipping(page);
    await page.getByRole('button', { name: 'Place order' }).click();
    await expect(page.locator('.order-confirmation')).toContainText('Order #42');
    await accountAction(page, 'Logout');
    await page.goto('/#orders/42');
    await signIn(page, 'beta');
    await expect(page.getByRole('alert')).toContainText('This order is unavailable.');
    await expect(page.getByText(shipping.address, { exact: false })).toHaveCount(0);
    await page.locator('#main').getByRole('link', { name: 'Order History' }).click();
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
});

test('empty checkout stays safe across refresh', async ({ page, store }) => {
    await page.goto('/#checkout');
    await expect(page.getByRole('heading', { name: 'Sign in to view your checkout' })).toBeVisible();
    expect(store.requests).not.toContain('GET /cart');
    await signIn(page);
    await expect(page.getByRole('heading', { name: 'Your shopping bag is empty.' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Your shopping bag is empty.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Place order' })).toHaveCount(0);
});
