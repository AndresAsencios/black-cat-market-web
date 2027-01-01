import { expect } from '@playwright/test';
import { accountAction, signIn, test } from './store.js';

const searchBox = page => page.getByRole('combobox', { name: 'Search groceries' });
const favoritesLink = page => page.getByRole('link', { name: 'Favorites', exact: true });

test('editing a search keeps the sticky input and catalog viewport stable', async ({ page, store }) => {
    store.products = Array.from({ length: 16 }, (_, index) => ({
        ...store.products[0],
        productId: index + 1,
        name: index % 2 ? 'Gala Apples' : 'Gala Apple Juice',
    }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#market?q=Gala');
    await expect(page.locator('.product')).toHaveCount(16);
    const search = searchBox(page);
    await expect(search).toHaveValue('Gala');
    await search.click();
    await search.press('End');
    await page.evaluate(() => document.scrollingElement.scrollTo({ top: 820, behavior: 'instant' }));

    const position = () =>
        page.evaluate(async () => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            return {
                rootTop: document.scrollingElement.scrollTop,
                inputTop: document.querySelector('#search input').getBoundingClientRect().top,
                marketTop: document.getElementById('market').getBoundingClientRect().top,
            };
        });
    const initial = await position();
    expect(initial.rootTop).toBeGreaterThan(240);

    const suggestions = page.getByRole('listbox', { name: 'Product suggestions' });
    for (const key of ' Apples') {
        await page.keyboard.type(key);
        expect(await position()).toEqual(initial);
    }
    await expect(suggestions.getByRole('option')).toHaveCount(6);
    await page.keyboard.type('z');
    await expect(suggestions).toBeHidden();
    expect(await position()).toEqual(initial);
    await search.press('ControlOrMeta+A');
    await search.press('Backspace');
    await expect(search).toBeFocused();
    await expect(page).toHaveURL(/#market\?q=Gala$/);
    expect(await position()).toEqual(initial);

    await search.fill('Gala Apples');
    await search.press('Enter');
    await expect(page).toHaveURL(/#market\?q=Gala\+Apples$/);
    await expect(page.locator('.product')).toHaveCount(8);
    await expect(page.locator('#market')).toBeFocused();
    await expect
        .poll(async () => {
            const { marketTop } = await position();
            const headerBottom = await page
                .locator('#header-user')
                .evaluate(header => header.getBoundingClientRect().bottom);
            return Math.abs(marketTop - headerBottom);
        })
        .toBeLessThan(1);
    await page.reload();
    await expect(search).toHaveValue('Gala Apples');
    await expect(page.locator('.product')).toHaveCount(8);
});

test('search suggestions use catalog data and support Arrow Down, Enter and Escape', async ({
    page,
    store,
}) => {
    store.products[0] = { ...store.products[0], featured: true };
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Merlin’s Market Picks' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Meet the Management' })).toBeVisible();
    const search = searchBox(page);
    await search.fill('Ju');
    const suggestions = page.getByRole('listbox', { name: 'Product suggestions' });
    await expect(suggestions.getByRole('option')).toHaveText('Juice$3.25');
    await expect(suggestions.locator('img')).toHaveAttribute('src', '/images/products/juice.jpg');
    await search.press('ArrowDown');
    await expect(search).toHaveAttribute('aria-activedescendant', 'search-option-0');
    await search.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Juice' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(search).toBeFocused();
    await search.fill('phone');
    await expect(suggestions.getByRole('option')).toContainText('Smartphone');
    await search.press('Escape');
    await expect(suggestions).toBeHidden();
    await search.press('Enter');
    await expect(page.locator('.product h3')).toHaveText(['Smartphone']);
    expect(store.requests.filter(request => request === 'GET /products')).toHaveLength(1);
});

test('favorites resolve current catalog values and keep guest and account IDs separate', async ({
    page,
    store,
}) => {
    await page.goto('/');
    const favoriteJuice = page.getByRole('button', { name: 'Favorite Juice' });
    await favoriteJuice.click();
    await expect(favoriteJuice).toHaveAttribute('aria-pressed', 'true');
    store.products[0] = { ...store.products[0], price: 5.5, stock: 0 };
    await favoritesLink(page).click();
    await expect(page.locator('#favorites-products')).toContainText('$5.50');
    await expect(page.locator('#favorites-products')).toContainText('Unavailable');

    await signIn(page);
    await expect(page.getByRole('heading', { name: 'No favorites yet.' })).toBeVisible();
    await page.getByRole('link', { name: 'Browse the Market' }).click();
    await page.getByRole('button', { name: 'Favorite Smartphone' }).click();
    await favoritesLink(page).click();
    await expect(page.locator('#favorites-products .product h3')).toHaveText('Smartphone');
    await page.reload();
    await expect(page.locator('#favorites-products .product h3')).toHaveText('Smartphone');
    await accountAction(page, 'Logout');
    await favoritesLink(page).click();
    await expect(page.locator('#favorites-products .product h3')).toHaveText('Juice');
    await signIn(page, 'beta');
    await expect(page.getByRole('heading', { name: 'No favorites yet.' })).toBeVisible();
    expect(
        await page.evaluate(() => JSON.parse(localStorage.getItem('black-cat-market:favorites:guest'))),
    ).toEqual([1]);
    await accountAction(page, 'Logout');
    await favoritesLink(page).click();
    await page.getByRole('button', { name: 'Favorite Juice' }).click();
    await expect(page.getByRole('heading', { name: 'No favorites yet.' })).toBeVisible();
});

test('product detail quantity and quick cart use the confirmed cart and preserve full-cart access', async ({
    page,
    store,
}, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    store.products[0] = { ...store.products[0], stock: 4 };
    store.products[1] = { ...store.products[1], categoryId: 1 };
    await page.goto('/#market');
    await signIn(page);
    await page.getByRole('button', { name: 'View image of Juice' }).click();
    const detail = page.getByRole('dialog', { name: 'Juice' });
    await expect(detail.getByRole('region', { name: 'Related products' })).toContainText('Smartphone');
    await detail.getByLabel('Quantity').fill('3');
    await detail.getByRole('button', { name: 'Favorite Juice' }).click();
    await expect(detail.getByRole('button', { name: 'Favorite Juice' })).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await detail.getByRole('button', { name: 'Add to Cart', exact: true }).click();
    await expect(page.locator('#cart-items')).toHaveText('3');
    expect(store.quantityWrites.at(-1)).toEqual({ id: 1, quantity: 3 });
    await detail.getByLabel('Quantity').fill('2');
    await detail.getByRole('button', { name: 'Add to Cart', exact: true }).click();
    await expect(detail.getByRole('status')).toContainText('Could not add this product');
    await expect(page.locator('#cart-items')).toHaveText('3');
    expect(store.requests.filter(request => request === 'POST /cart/products/1')).toHaveLength(1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Dismiss notification' }).click();
    const toggle = page.getByRole('button', { name: 'Quick cart preview' });
    await toggle.press('Enter');
    const preview = page.getByRole('region', { name: 'Quick cart' });
    await expect(preview).toContainText('Quantity: 3');
    await expect(preview).toContainText('$9.75');
    await expect(preview.getByRole('link', { name: 'Checkout' })).toHaveAttribute('href', '#checkout');
    await preview.screenshot({ path: testInfo.outputPath('desktop-quick-cart.png') });
    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();
    await expect(toggle).toBeFocused();
    await toggle.click();
    await page.locator('#market-title').click();
    await expect(preview).toBeHidden();
    await toggle.click();
    await preview.getByRole('link', { name: 'View Cart' }).click();
    await expect(page.getByRole('heading', { name: 'Cart', exact: true })).toBeVisible();
});

test('the original developer portrait has a graceful fallback and sleeping Merlin respects reduced motion', async ({
    page,
    store,
}, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#about');
    const portrait = page.getByRole('img', { name: 'Portrait of Andres Asencios', exact: true });
    await portrait.scrollIntoViewIfNeeded();
    await expect.poll(() => portrait.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('.developer-portrait')).toHaveCSS('aspect-ratio', '4 / 5');
    await page
        .locator('.story-developer')
        .screenshot({ path: testInfo.outputPath('desktop-developer-story.png') });

    const merlin = page.getByRole('button', { name: 'Wake sleeping Merlin' });
    await merlin.scrollIntoViewIfNeeded();
    await expect(merlin.locator('img')).toHaveCSS('animation-name', 'none');
    await merlin.press('Enter');
    await expect(page.locator('.merlin-reaction')).toHaveText('I was just resting my whiskers.');
    await expect(merlin.locator('img')).toHaveCSS('animation-name', 'none');

    await page.route('**/images/developer/andres-asencios.png', route => route.abort());
    await page.reload();
    await page.locator('.developer-portrait').scrollIntoViewIfNeeded();
    await expect(page.getByRole('img', { name: 'Portrait of Andres Asencios unavailable' })).toBeVisible();
    await expect(page.locator('.developer-copy').getByRole('link', { name: /GitHub/ })).toHaveAttribute(
        'href',
        'https://github.com/AndresAsencios',
    );
    expect(store.requests).toEqual([]);
});
