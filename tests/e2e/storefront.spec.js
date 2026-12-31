import { expect } from '@playwright/test';
import { test, signIn, accountAction, delayResponse, juice, phone } from './store.js';

test.beforeEach(async ({ page, store }) => {
    await page.goto('/');
    await expect(page.locator('.product')).toHaveCount(store.products.length);
    await expect(page.locator('#category-select option')).toHaveCount(3);
});

test('renders escaped product data, local brand fonts and real images', async ({ page, store }) => {
    await expect(page).toHaveTitle('Black Cat Market');
    await expect(page.locator('.product p').first()).toHaveText(juice.description);
    await expect(page.locator('.product b')).toHaveCount(0);
    await expect(page.locator('.add-button').first()).toBeHidden();
    await expect(page.getByAltText('Juice')).toHaveJSProperty('complete', true);
    await expect(page.getByAltText('Juice')).toHaveAttribute('src', /juice.jpg$/);
    expect(
        await page.evaluate(async () => (await document.fonts.load('400 16px "Inter Variable"')).length),
    ).toBeGreaterThan(0);
    expect(
        await page.evaluate(
            async () => (await document.fonts.load('italic 500 36px "Playfair Display Variable"')).length,
        ),
    ).toBeGreaterThan(0);
    const name = 'Test " title="bad <b>{{name}}</b>';
    store.products = [{ ...juice, name }];
    await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Home', exact: true })
        .click();
    await expect(page.locator('.product img')).toHaveAttribute('alt', name);
    await expect(page.locator('.product img')).not.toHaveAttribute('title');
    await page.locator('.product img').click();
    await expect(page.locator('#image-header')).toHaveText(name);
});

test('filters by category, type and price and resets on Home', async ({ page }) => {
    await expect(page.locator('#max-price-display')).toHaveText('400');
    await page.locator('#filters').click();
    await page.locator('#category-select').selectOption('2');
    await expect(page.locator('.product')).toHaveCount(1);
    await expect(page.getByAltText('Smartphone')).toBeVisible();
    await page.locator('#subcategory-select').selectOption('Whole Grain');
    await expect(page.getByText('No products match these filters.')).toBeVisible();
    await page.locator('#category-select').selectOption('0');
    await expect(page.getByAltText('Juice')).toBeVisible();
    await page.locator('#subcategory-select').selectOption('');
    await expect(page.locator('.product')).toHaveCount(2);
    await page.locator('#max-price').fill('200');
    await expect(page.locator('.product')).toHaveCount(1);
    await page.locator('#min-price').fill('250');
    await expect(page.locator('#max-price-display')).toHaveText('250');
    await expect(page.getByText('No products match these filters.')).toBeVisible();
    await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Home', exact: true })
        .click();
    await expect(page.locator('.product')).toHaveCount(2);
    await expect(page.locator('#max-price')).toHaveValue('400');
});

test('login failure stays open, duplicate submissions are ignored, session survives reload', async ({
    page,
    store,
}) => {
    await page.getByText('login', { exact: true }).click();
    await page.locator('#login-form .btn-primary').evaluate(button => {
        button.click();
        button.click();
    });
    await expect(page.locator('#login-error')).toContainText('Incorrect');
    expect(store.requests.filter(r => r === 'POST /login')).toHaveLength(1);
    await page.getByText('Cancel').click();
    await signIn(page);
    await page.reload();
    await expect(page.locator('#header-user')).toContainText('alpha');
    await accountAction(page, 'Logout');
    await expect(page.locator('#cart-items')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('user') === null)).toBe(true);
});

test('repeated additions, reload, totals and clear follow the server cart', async ({ page }) => {
    await signIn(page);
    const add = page.locator('.add-button button').first();
    await add.click();
    await add.click();
    await expect(page.locator('#cart-items')).toHaveText('2');
    await page.reload();
    await expect(page.locator('#cart-items')).toHaveText('2');
    await page.getByRole('button', { name: /View Cart/ }).click();
    await expect(page.locator('.cart-item')).toContainText('Quantity: 2');
    await expect(page.locator('.cart-total')).toHaveText('Total: $6.50');
    const clear = page.getByRole('button', { name: 'Clear cart', exact: true });
    await clear.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Clear cart', exact: true }).click();
    await expect(page.locator('#cart-items')).toHaveText('0');
    await expect(page.locator('.cart-total')).toHaveText('Total: $0.00');
    await expect(clear).toBeDisabled();
});

test('Smartphone fallback decodes in catalog, detail and cart, including network errors', async ({
    page,
}) => {
    const image = page.getByAltText('Smartphone', { exact: true });
    const decoded = async locator => {
        await expect(locator).toHaveAttribute('src', /\/images\/brand\/product-placeholder\.svg$/);
        await expect.poll(() => locator.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    };
    await decoded(image);
    await image.click();
    await decoded(page.locator('#product-image'));
    await page.locator('#product-image').click();
    await signIn(page);
    await page.locator('.add-button button').last().click();
    await page.getByRole('button', { name: /View Cart/ }).click();
    await decoded(page.locator('.cart-item img'));
    await image.click();
    await decoded(page.locator('#product-image'));
    await page.route('**/broken.jpg', r => r.abort());
    await page.locator('#product-image').evaluate(img => {
        img.src = '/broken.jpg';
    });
    await decoded(page.locator('#product-image'));
});

test('profile updates persist and private data is cleared between accounts', async ({ page }) => {
    await signIn(page);
    await page.locator('.add-button button').first().click();
    await expect(page.locator('#cart-items')).toHaveText('1');
    await accountAction(page, 'My Profile');
    const name = "A'B <sample>";
    await page.locator('#firstName').fill(name);
    await page.getByText('Update', { exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('updated');
    await page.reload();
    await accountAction(page, 'My Profile');
    await expect(page.locator('#firstName')).toHaveValue(name);
    await accountAction(page, 'Logout');
    await expect(page.locator('#firstName')).toHaveCount(0);
    await signIn(page, 'beta');
    await page.getByRole('button', { name: /View Cart/ }).click();
    await expect(page.getByText('Your shopping bag is empty.')).toBeVisible();
    await expect(page.locator('#cart-items')).toHaveText('0');
    await accountAction(page, 'My Profile');
    await expect(page.locator('#firstName')).toHaveValue('beta');
});

test('403 retains the account and protected 401 ends it', async ({ page, store }) => {
    await signIn(page);
    store.profileStatus = 403;
    await accountAction(page, 'My Profile');
    await expect(page.getByText(/do not have permission/)).toBeVisible();
    await page.locator('.customer-account summary').click();
    await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();
    store.profileStatus = 401;
    await accountAction(page, 'My Profile');
    await expect(page.getByText('login', { exact: true })).toBeVisible();
    await expect(page.locator('#main .product')).toHaveCount(2);
});

test('older searches cannot replace newer results', async ({ page }) => {
    await page.locator('#filters').click();
    const delayed = await delayResponse(page, /\/products\?cat=1$/, [juice]);
    await page.locator('#category-select').selectOption('1');
    await delayed.started;
    await page.locator('#category-select').selectOption('2');
    await expect(page.getByAltText('Smartphone')).toBeVisible();
    await delayed.release();
    await expect(page.getByAltText('Smartphone')).toBeVisible();
    await expect(page.locator('.product')).toHaveCount(1);
});

test('late profile response cannot replace Home', async ({ page }) => {
    await signIn(page);
    const delayed = await delayResponse(page, /\/profile$/, { firstName: 'late' });
    await accountAction(page, 'My Profile');
    await delayed.started;
    await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Home', exact: true })
        .click();
    await expect(page.locator('.product')).toHaveCount(2);
    await delayed.release();
    await expect(page.locator('#firstName')).toHaveCount(0);
    await expect(page.locator('.product')).toHaveCount(2);
});

test('old cart response cannot repopulate a different session', async ({ page }) => {
    await signIn(page);
    const delayed = await delayResponse(page, /\/cart\/products\/1$/, {
        items: { 1: { quantity: 1, product: phone } },
        total: phone.price,
    });
    await page.locator('.add-button button').first().click();
    await delayed.started;
    await accountAction(page, 'Logout');
    await signIn(page, 'beta');
    await page.getByRole('button', { name: /View Cart/ }).click();
    await expect(page.getByText('Your shopping bag is empty.')).toBeVisible();
    await delayed.release();
    await expect(page.locator('#cart-items')).toHaveText('0');
    await expect(page.getByText('Your shopping bag is empty.')).toBeVisible();
});

test('malformed browser storage is removed without disrupting the catalog', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('user', '{'));
    await page.reload();
    await expect(page.getByText('Please sign in again.')).toBeVisible();
    await expect(page.locator('.product')).toHaveCount(2);
    expect(await page.evaluate(() => localStorage.getItem('user') === null)).toBe(true);
});

test('template failure is recoverable and cannot expose old customer fields', async ({ page }) => {
    await signIn(page);
    await page.route('**/templates/profile.html', route => route.fulfill({ status: 503 }), { times: 1 });
    await accountAction(page, 'My Profile');
    await expect(page.getByText(/Could not load this section/)).toBeVisible();
    await expect(page.locator('#firstName')).toHaveCount(0);
    await accountAction(page, 'My Profile');
    await expect(page.locator('#firstName')).toHaveValue('alpha');
});

test('logout invalidates a delayed private template', async ({ page }) => {
    await signIn(page);
    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    await page.route('**/templates/profile.html', async route => {
        const response = await route.fetch();
        started.resolve();
        await release.promise;
        await route.fulfill({ response });
    });
    await accountAction(page, 'My Profile');
    await started.promise;
    await accountAction(page, 'Logout');
    await expect(page.locator('.product')).toHaveCount(2);
    const finished = page.waitForEvent('requestfinished', r => r.url().endsWith('/templates/profile.html'));
    release.resolve();
    await finished;
    await signIn(page, 'beta');
    await expect(page.locator('#firstName')).toHaveCount(0);
    await expect(page.locator('.product')).toHaveCount(2);
});
