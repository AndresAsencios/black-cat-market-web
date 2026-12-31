import { expect } from '@playwright/test';
import { juice, signIn, test } from './store.js';

const rice = {
    ...juice,
    productId: 39,
    name: 'Jasmine Rice 5lb',
    subCategory: 'Whole Grain',
    imageUrl: 'jasmine-rice.jpg',
    description: 'Fragrant jasmine rice, perfect for Asian dishes.',
    price: 6.99,
    stock: 40,
};

test.beforeEach(async ({ page, store }) => {
    store.products = [
        rice,
        {
            ...rice,
            productId: 60,
            subCategory: 'Organic',
            description: 'Premium fragrant jasmine rice for Asian cooking.',
            price: 7.49,
            stock: 0,
        },
        {
            ...rice,
            productId: 61,
            description: 'Long-grain jasmine rice with authentic flavor.',
            price: 7.49,
        },
        {
            ...juice,
            name: 'Maple Syrup',
            description: 'Pure Grade A maple syrup from Vermont.',
            subCategory: 'Natural',
            imageUrl: 'maple-syrup.jpg',
            price: 12.99,
            stock: 25,
        },
    ];
    await page.goto('/');
    await expect(page.locator('.product')).toHaveCount(4);
});

async function openCart(page) {
    await page.getByRole('button', { name: /View Cart/ }).click();
    await expect(page.getByRole('heading', { name: 'Order summary' })).toBeVisible();
}

async function addRice(page) {
    await page
        .locator('.product')
        .first()
        .getByRole('button', { name: /Add Jasmine Rice/ })
        .click();
    await expect(page.locator('#cart-items')).toHaveText('1');
}

test('quantity changes persist and use server line totals and cart total', async ({ page, store }) => {
    store.discount = 0.1;
    await signIn(page);
    await addRice(page);
    await openCart(page);
    const increase = page.getByRole('button', { name: 'Increase quantity of Jasmine Rice 5lb, Whole Grain' });
    const decrease = page.getByRole('button', { name: 'Decrease quantity of Jasmine Rice 5lb, Whole Grain' });
    await expect(decrease).toBeDisabled();
    await increase.evaluate(button => {
        button.click();
        button.click();
    });
    await expect(page.locator('#cart-items')).toHaveText('3');
    await expect(page.locator('.line-total')).toContainText('$18.87');
    await expect(page.locator('.cart-summary')).toContainText('Subtotal$20.97');
    await expect(page.locator('.cart-total')).toHaveText('Total: $18.87');
    await expect(page.getByText('Cart quantity updated.')).toHaveCount(0);
    await decrease.focus();
    await decrease.press('Enter');
    await expect(page.locator('#cart-items')).toHaveText('2');
    await expect(decrease).toBeFocused();
    await expect(page.getByText('Cart quantity updated.')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('#cart-items')).toHaveText('2');
    await openCart(page);
    await expect(page.locator('.cart-item')).toContainText('Quantity: 2');
    await expect(page.locator('.line-total')).toContainText('$12.58');
    await decrease.click();
    await expect(decrease).toBeDisabled();
    expect(store.quantityWrites).toEqual([
        { id: 39, quantity: 2 },
        { id: 39, quantity: 3 },
        { id: 39, quantity: 2 },
        { id: 39, quantity: 1 },
    ]);
});

test('failed quantity updates leave one dismissible error and allow retry', async ({ page, store }) => {
    await page.clock.install();
    await signIn(page);
    await addRice(page);
    await openCart(page);
    const increase = page.getByRole('button', { name: /Increase quantity/ });
    store.quantityStatus = 503;
    await increase.click();
    await expect(page.getByRole('alert')).toContainText('Could not update the quantity.');
    await expect(page.locator('#cart-items')).toHaveText('1');
    await expect(page.locator('.cart-item')).toContainText('Quantity: 1');
    await expect(page.locator('.line-total')).toContainText('$6.99');
    const repeatedFailure = page.waitForResponse(
        response => response.url().endsWith('/cart/products/39') && response.request().method() === 'PUT',
    );
    await increase.click();
    expect((await repeatedFailure).status()).toBe(503);
    await page.clock.fastForward(6000);
    const error = page.getByRole('alert').filter({ hasText: 'Could not update the quantity.' });
    await expect(error).toHaveCount(1);
    await expect(error).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss notification' }).press('Enter');
    await expect(error).toHaveCount(0);
    await expect(increase).toBeFocused();
    store.quantityStatus = 200;
    await increase.click();
    await expect(page.locator('#cart-items')).toHaveText('2');
});

test('cart load failure is distinct from an empty cart and retry is functional', async ({ page, store }) => {
    await signIn(page);
    store.cartStatus = 503;
    await page.getByRole('button', { name: /View Cart/ }).click();
    await expect(page.getByRole('alert')).toContainText('Could not load your cart.');
    await expect(page.locator('.empty-cart')).toHaveCount(0);
    store.cartStatus = 200;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Your shopping bag is empty.' })).toBeVisible();
});

test('clearing requires confirmation and reveals the illustrated empty state', async ({ page, store }) => {
    await signIn(page);
    await addRice(page);
    await openCart(page);
    const clear = page.getByRole('button', { name: 'Clear cart', exact: true });
    await clear.click();
    const dialog = page.getByRole('dialog', { name: 'Clear your cart?' });
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(clear).toBeFocused();
    expect(store.requests).not.toContain('DELETE /cart');
    await clear.click();
    await dialog.getByRole('button', { name: 'Clear cart' }).click();
    await expect(page.locator('#cart-items')).toHaveText('0');
    await expect(page.locator('.empty-cart img')).toHaveAttribute(
        'src',
        '/images/illustrations/empty-cart.png',
    );
    await expect
        .poll(() => page.locator('.empty-cart img').evaluate(image => image.naturalWidth))
        .toBeGreaterThan(0);
    await expect(page.getByText('Nothing in here but me.')).toBeVisible();
    await page.getByRole('link', { name: 'Browse the Market' }).click();
    await expect(page.locator('#market')).toBeFocused();
});

test('variant cards and details expose real stock and purchase feedback', async ({ page, store }) => {
    const cards = page.locator('.product');
    await expect(cards).toHaveCount(4);
    await expect(cards.locator('.product-variant')).toHaveText([
        'Whole Grain',
        'Organic',
        'Whole Grain',
        'Natural',
    ]);
    await expect(cards.first()).toContainText('40 in stock');
    await expect(cards.nth(1).getByRole('button', { name: 'Add to Cart' })).toBeDisabled();
    await cards
        .nth(1)
        .getByRole('button', { name: /View image/ })
        .click();
    let detail = page.getByRole('dialog', { name: rice.name });
    await expect(detail).toContainText('Out of stock');
    await expect(detail.getByRole('button', { name: 'Add to Cart' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await cards
        .first()
        .getByRole('button', { name: /View image/ })
        .click();
    await detail.getByRole('button', { name: 'Sign in to add to cart' }).click();
    await expect(page.locator('#username')).toBeFocused();
    expect(store.requests).not.toContain('POST /cart/products/39');
    await page.keyboard.press('Escape');
    await signIn(page);
    const photo = cards.first().getByRole('button', { name: /View image/ });
    await photo.press('Enter');
    await expect(detail).toContainText(rice.description);
    await expect(detail).toContainText('Grocery');
    await expect(detail).toContainText('Whole Grain');
    await expect(detail).toContainText('$6.99');
    await expect(detail).toContainText('40 in stock');
    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    await page.route(
        '**/cart/products/39',
        async route => {
            started.resolve();
            await release.promise;
            await route.fallback();
        },
        { times: 1 },
    );
    await detail.getByRole('button', { name: 'Add to Cart' }).click();
    await started.promise;
    try {
        await expect(detail.getByRole('button', { name: 'Adding…' })).toBeDisabled();
    } finally {
        release.resolve();
    }
    await expect(detail.getByRole('status')).toHaveText('Added to your cart.');
    await expect(page.locator('#cart-items')).toHaveText('1');
    await page.keyboard.press('Escape');
    await expect(photo).toBeFocused();
    await openCart(page);
    const cartPhoto = page.locator('.cart-item .photo');
    await cartPhoto.press('Enter');
    await detail.getByRole('button', { name: 'Add to Cart' }).click();
    await expect(detail.getByRole('status')).toHaveText('Added to your cart.');
    await expect(page.locator('.cart-item')).toContainText('Quantity: 2');
    await page.keyboard.press('Escape');
    await expect(cartPhoto).toBeFocused();
});

test('filter feedback and zero results reset the search and filters together', async ({ page }) => {
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.locator('#subcategory-select').selectOption('Organic');
    await expect(page.locator('#filter-description')).toHaveText('Active filters: Organic');
    await expect(page.locator('#results-count')).toHaveText('1 item');
    const search = page.getByRole('combobox', { name: 'Search groceries' });
    await search.fill('Maple');
    await search.press('Enter');
    await expect(page.locator('#results-count')).toHaveText('0 items');
    await expect(page.getByRole('heading', { name: "We've searched every shelf." })).toBeVisible();
    await expect(page.locator('.state img')).toHaveAttribute('src', '/images/illustrations/no-results.png');
    await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
    await expect(page.locator('#results-count')).toHaveText('4 items');
    await expect(search).toHaveValue('');
    await expect(page.locator('#subcategory-select')).toHaveValue('');
    await expect(page.locator('#active-filters')).toBeHidden();
});

test('desktop and mobile shopping layouts fit the viewport', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.getByRole('link', { name: 'Explore the market' }).click();
    await expect(page.locator('#market')).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath('desktop-catalog.png') });
    await page
        .locator('.product')
        .first()
        .getByRole('button', { name: /View image/ })
        .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('desktop-product-detail.png') });
    await page.keyboard.press('Escape');
    await addRice(page);
    await page
        .locator('.product')
        .last()
        .getByRole('button', { name: /Add Maple Syrup/ })
        .click();
    await expect(page.locator('#cart-items')).toHaveText('2');
    await openCart(page);
    const summary = page.locator('.cart-summary');
    const lines = page.locator('.cart-lines');
    expect((await summary.boundingBox()).x).toBeGreaterThan((await lines.boundingBox()).x);
    await page.locator('#errors').evaluate(el => {
        el.hidden = true;
    });
    await page.screenshot({ path: testInfo.outputPath('desktop-cart.png') });
    for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        expect((await summary.boundingBox()).y).toBeGreaterThan((await lines.boundingBox()).y);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await page.screenshot({ path: testInfo.outputPath('mobile-cart.png'), fullPage: true });
    await page.getByRole('button', { name: 'Clear cart', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Clear cart', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Your shopping bag is empty.' })).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: testInfo.outputPath('desktop-empty-cart.png') });
});
