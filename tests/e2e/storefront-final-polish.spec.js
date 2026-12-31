import { expect } from '@playwright/test';
import { signIn, test } from './store.js';

const desktopProducts = [
    { name: 'Orange Juice', imageUrl: 'juice.jpg', price: 3.25, subCategory: 'Juice', stock: 9 },
    {
        name: 'Jasmine Rice 5lb',
        imageUrl: 'jasmine-rice.jpg',
        price: 6.99,
        subCategory: 'Whole Grain',
        stock: 14,
    },
    { name: 'Gala Apples', imageUrl: 'gala-apples.jpg', price: 4.49, subCategory: 'Fresh', stock: 20 },
    { name: 'Maple Syrup', imageUrl: 'maple-syrup.jpg', price: 12.99, subCategory: 'Natural', stock: 0 },
].map((product, index) => ({
    ...product,
    productId: index + 1,
    categoryId: 1,
    description:
        index % 2 ? 'A pantry staple for everyday cooking and weekend meals.' : 'Fresh market favorites.',
}));

async function scrollToBottom(page) {
    await page.evaluate(() => {
        const root = document.scrollingElement;
        root.scrollTo({ top: root.scrollHeight, behavior: 'instant' });
    });
}

for (const motion of ['no-preference', 'reduce']) {
    test(
        'one back-to-top control reaches the absolute top and keeps filters with motion ' + motion,
        async ({ page, store }) => {
            store.products = Array.from({ length: 12 }, (_, index) => ({
                ...desktopProducts[index % desktopProducts.length],
                productId: index + 1,
            }));
            await page.setViewportSize({ width: 1440, height: 900 });
            await page.emulateMedia({ reducedMotion: motion });
            await page.goto('/#market');
            await expect(page.locator('.product')).toHaveCount(12);
            await page.getByRole('button', { name: 'Grocery', exact: true }).click();
            await expect(page.getByRole('button', { name: 'Grocery', exact: true })).toHaveAttribute(
                'aria-pressed',
                'true',
            );
            await expect(page.locator('.product')).toHaveCount(12);
            const requests = store.requests.length;

            await scrollToBottom(page);
            const control = page.getByRole('button', { name: 'Back to top', exact: true });
            await expect(control).toBeVisible();
            await expect(page.locator('[data-action="top"]')).toHaveCount(1);
            await expect(page.getByRole('link', { name: 'Back to top' })).toHaveCount(0);
            const position = await page.evaluate(() => ({
                scroller: document.scrollingElement.tagName,
                page: document.scrollingElement.scrollTop,
                main: document.querySelector('main').scrollTop,
                merlinRight: document.querySelector('.footer-mascot').getBoundingClientRect().right,
                buttonLeft: document.querySelector('.back-to-top').getBoundingClientRect().left,
            }));
            expect(position.scroller).toBe('HTML');
            expect(position.page).toBeGreaterThan(240);
            expect(position.main).toBe(0);
            expect(position.merlinRight).toBeLessThan(position.buttonLeft);

            await control.press('Enter');
            await expect.poll(() => page.evaluate(() => document.scrollingElement.scrollTop)).toBe(0);
            await expect(page.locator('.brand')).toBeFocused();
            await expect(page.getByRole('heading', { name: 'Good food. Good fortune.' })).toBeInViewport({
                ratio: 1,
            });
            await expect(page.locator('.back-to-top')).toBeHidden();
            await expect(page).toHaveURL(/#market$/);
            await expect(page.getByRole('button', { name: 'Grocery', exact: true })).toHaveAttribute(
                'aria-pressed',
                'true',
            );
            expect(store.requests).toHaveLength(requests);
        },
    );
}

test('desktop storefront keeps cards, header panels and the developer story aligned', async ({
    page,
    store,
}, testInfo) => {
    store.products = desktopProducts;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#market');
    await signIn(page);
    const cards = page.locator('.product');
    await expect(cards).toHaveCount(4);
    await expect
        .poll(() =>
            cards
                .locator('.photo img')
                .evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0)),
        )
        .toBe(true);
    const purchaseBottoms = await cards
        .locator('.product-purchase:visible')
        .evaluateAll(buttons => buttons.map(button => Math.round(button.getBoundingClientRect().bottom)));
    expect(purchaseBottoms).toHaveLength(4);
    expect(new Set(purchaseBottoms).size).toBe(1);
    await page.locator('#market').evaluate(market => market.scrollIntoView({ behavior: 'instant' }));
    await page.screenshot({ path: testInfo.outputPath('desktop-catalog.png') });

    await page.setViewportSize({ width: 930, height: 900 });
    const header = await page.locator('.navbar-market').evaluate(element => ({
        width: window.innerWidth,
        pageWidth: document.documentElement.scrollWidth,
        searchRight: element.querySelector('#search').getBoundingClientRect().right,
        accountLeft: element.querySelector('.account-actions').getBoundingClientRect().left,
    }));
    expect(header.pageWidth).toBe(header.width);
    expect(header.searchRight).toBeLessThan(header.accountLeft);
    await page.setViewportSize({ width: 1440, height: 900 });

    const accountToggle = page.locator('.customer-account summary');
    await accountToggle.click();
    const accountMenu = page.locator('.customer-account-links');
    await expect(accountMenu.getByRole('link', { name: 'My Profile' })).toBeVisible();
    const accountBox = await accountToggle.boundingBox();
    const menuBox = await accountMenu.boundingBox();
    expect(menuBox.y).toBeGreaterThan(accountBox.y + accountBox.height);
    expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(1440);
    await page.keyboard.press('Escape');

    const search = page.getByRole('combobox', { name: 'Search groceries' });
    await search.fill('Gala');
    const suggestions = page.getByRole('listbox', { name: 'Product suggestions' });
    await expect(suggestions).toContainText('Gala Apples');
    await expect(suggestions.locator('img')).toHaveJSProperty('complete', true);
    const searchBox = await search.boundingBox();
    const suggestionsBox = await suggestions.boundingBox();
    expect(suggestionsBox.y).toBeGreaterThan(searchBox.y + searchBox.height);
    expect(suggestionsBox.x + suggestionsBox.width).toBeLessThanOrEqual(1440);
    await page.screenshot({ path: testInfo.outputPath('desktop-search.png') });
    await search.press('Escape');

    await page.getByRole('button', { name: 'Add Gala Apples (Fresh) to cart' }).click();
    await expect(page.locator('#cart-items')).toHaveText('1');
    await page.getByRole('button', { name: 'Dismiss market update' }).click();
    const toggle = page.getByRole('button', { name: 'Quick cart preview' });
    await toggle.click();
    const preview = page.getByRole('region', { name: 'Quick cart' });
    await expect(preview).toContainText('Gala Apples');
    const previewBox = await preview.boundingBox();
    const toggleBox = await toggle.boundingBox();
    expect(previewBox.y).toBeGreaterThan(toggleBox.y + toggleBox.height);
    expect(previewBox.x + previewBox.width).toBeLessThanOrEqual(1440);
    await page.screenshot({ path: testInfo.outputPath('desktop-quick-cart.png') });

    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Our Story' }).click();
    await page.setViewportSize({ width: 1440, height: 1000 });
    const portrait = page.getByRole('img', { name: 'Portrait of Andres Asencios', exact: true });
    await portrait.scrollIntoViewIfNeeded();
    await expect(portrait).toHaveAttribute('src', '/images/developer/andres-asencios.png');
    await expect.poll(() => portrait.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await scrollToBottom(page);
    const merlin = page.getByRole('button', { name: 'Wake sleeping Merlin' });
    await expect(merlin).toBeInViewport({ ratio: 1 });
    await merlin.click();
    await expect(page.locator('.merlin-reaction')).toHaveText('I was just resting my whiskers.');
    await expect(page.locator('.back-to-top')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('desktop-story-and-footer.png') });
    await page.getByRole('button', { name: 'Back to top', exact: true }).click();
    await expect.poll(() => page.evaluate(() => document.scrollingElement.scrollTop)).toBe(0);
    await expect(page).toHaveURL(/#about$/);
});
