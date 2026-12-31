import { expect } from '@playwright/test';
import { test, signIn, accountAction, juice, phone } from './store.js';

test.beforeEach(async ({ page, store }) => {
    // Reseeded IDs demonstrate that names drive icons while IDs drive API requests.
    store.products = [
        { ...juice, categoryId: 44 },
        { ...phone, categoryId: 91 },
    ];
    await page.route('**/categories', route =>
        route.fulfill({
            json: [
                { categoryId: 44, name: 'Fresh Produce' },
                { categoryId: 52, name: 'Dairy & Eggs' },
                { categoryId: 61, name: 'Pantry Staples' },
                { categoryId: 91, name: 'Seasonal' },
            ],
        }),
    );
});

for (const [width, height, art, columns] of [
    [1440, 900, 'desktop', 4],
    [768, 1024, 'desktop', 2],
    [390, 844, 'mobile', 2],
    [320, 720, 'mobile', 2],
]) {
    test('hero and keyboard navigation at ' + width + 'px', async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/');
        await expect(page.locator('.product')).toHaveCount(2);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Good food. Good fortune.');
        const picture = page.locator('.hero img');
        await expect.poll(() => picture.evaluate(img => img.currentSrc)).toContain('hero-' + art + '.webp');
        await expect.poll(() => picture.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
        if (width === 320) {
            const lines = await page.getByRole('button', { name: 'All groceries' }).evaluate(button => {
                const range = document.createRange();
                range.selectNode(button.lastChild);
                return new Set([...range.getClientRects()].map(rect => rect.top)).size;
            });
            expect(lines).toBeLessThanOrEqual(2);
        }
        const cta = page.getByRole('link', { name: 'Explore the market' });
        await cta.focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('#market')).toBeFocused();
        await expect(page.locator('#categories')).toBeInViewport();
        await page.keyboard.press('Tab');
        await expect(page.getByRole('button', { name: 'All groceries' })).toBeFocused();
        expect(
            await page
                .locator('.products')
                .evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length),
        ).toBe(columns);
        const filters = page.getByRole('button', { name: 'Filters', exact: true });
        await filters.click();
        await expect(filters).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('#filter-panel')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        await expect(cta).toHaveCSS('transition-duration', '0s');
    });
}

test('mobile menu, escape, login and profile work from the keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const menu = page.getByRole('button', { name: 'Menu' });
    await menu.press('Enter');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await menu.press('Enter');
    await page.keyboard.press('Tab');
    await expect(
        page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(
        page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Shop', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#market')).toBeFocused();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: /View Cart/ }).press('Enter');
    await expect(page.locator('#username')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#password')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('.cart')).toBeFocused();
    await signIn(page);
    await menu.click();
    await accountAction(page, 'My Profile');
    await expect(page.locator('#firstName')).toHaveValue('alpha');
    await expect(page.locator('#navigation')).toBeHidden();
    await menu.click();
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Shop' }).click();
    await expect(page.locator('.product')).toHaveCount(2);
});

test('API category buttons use mapped assets and keep filters synchronized', async ({ page }) => {
    await page.goto('/');
    for (const [name, icon] of [
        ['Fresh Produce', 'fresh-produce'],
        ['Dairy & Eggs', 'dairy-eggs'],
        ['Pantry Staples', 'pantry-staples'],
        ['Seasonal', 'all'],
    ]) {
        await expect(page.getByRole('button', { name }).locator('img')).toHaveAttribute(
            'src',
            '/images/icons/category-' + icon + '.svg',
        );
    }
    const seasonal = page.getByRole('button', { name: 'Seasonal' });
    await seasonal.click();
    await expect(seasonal).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.product h3')).toHaveText('Smartphone');
    await page.locator('#filters').click();
    await expect(page.locator('#category-select')).toHaveValue('91');
    await page.locator('#category-select').selectOption('44');
    await expect(page.locator('.product h3')).toHaveText('Juice');
    await expect(page.getByRole('button', { name: 'Fresh Produce' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Reset filters' }).click();
    await expect(page.locator('.product')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'All groceries' })).toHaveAttribute('aria-pressed', 'true');
});

test('search, sorting, unavailable stock and keyboard detail use catalog values', async ({ page, store }) => {
    store.products[1].featured = true;
    store.products[1].stock = 0;
    await page.goto('/');
    await expect(page.locator('.product h3').first()).toHaveText('Smartphone');
    await expect(page.getByText('Unavailable', { exact: true })).toBeVisible();
    await expect(page.locator('.product').first().locator('.guest-add')).toHaveCount(0);
    await page.locator('#sort').selectOption('low');
    await expect(page.locator('.product h3').first()).toHaveText('Juice');
    const search = page.getByRole('combobox', { name: 'Search groceries' });
    await search.fill('PHONE');
    await search.press('Enter');
    await expect(page.locator('.product')).toHaveCount(1);
    await expect(page.locator('.product h3')).toHaveText('Smartphone');
    await page.locator('#query button').click();
    await expect(page.locator('.product')).toHaveCount(2);
    const image = page.getByRole('button', { name: 'View image of Juice' });
    await image.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Juice' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(image).toBeFocused();
    await page.getByRole('button', { name: 'Login to add Juice to cart' }).click();
    await expect(page.locator('#login-form')).toBeVisible();
    expect(store.requests).not.toContain('POST /cart/products/1');
});

test('catalog failures expose a working retry', async ({ page }) => {
    await page.route('**/products', route => route.fulfill({ status: 503 }), { times: 1 });
    await page.goto('/');
    await expect(page.getByRole('alert')).toContainText('Could not load products.');
    await page.getByText('Reload market').click();
    await expect(page.locator('.product')).toHaveCount(2);
    await expect(page.locator('#max-price-display')).toHaveText('400');
});
