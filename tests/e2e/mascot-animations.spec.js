import { expect } from '@playwright/test';
import { delayResponse, signIn, test } from './store.js';

const notice = page => page.locator('#mascot-notice');
const badge = page => page.locator('#cart-items');
const cart = page => page.getByRole('button', { name: /View Cart/ });
const add = page => page.locator('.add-button button');

async function browseSignedIn(page) {
    await page.goto('/#market');
    await signIn(page);
    await expect(add(page)).toHaveCount(2);
}

test('a confirmed cart addition packs the selected thumbnail without stealing focus', async ({
    page,
    store,
}, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    store.products = [
        {
            ...store.products[0],
            name: 'Orange Juice',
            description: 'Fresh orange juice.',
            subCategory: 'Juice',
        },
        {
            ...store.products[1],
            name: 'Jasmine Rice',
            description: 'Fragrant jasmine rice.',
            subCategory: 'Whole Grain',
            imageUrl: 'jasmine-rice.jpg',
            categoryId: 1,
        },
    ];
    await browseSignedIn(page);
    await add(page).first().press('Enter');
    await expect(badge(page)).toHaveText('1');
    await expect(badge(page)).toHaveClass(/is-pulsing/);
    await expect(notice(page)).toBeVisible();
    await expect(notice(page).getByRole('status')).toHaveText('Merlin packed your Orange Juice!');
    await expect(notice(page).locator('.packing-product')).toHaveAttribute('src', /juice.jpg$/);
    await expect(notice(page).locator('.packing-product')).toHaveCSS('animation-name', 'pack-thumbnail');
    await expect(notice(page).locator('.packing-bag')).toHaveAttribute(
        'src',
        '/images/brand/grocery-bag.svg',
    );
    await expect(notice(page).locator('.packing-merlin')).toHaveAttribute(
        'src',
        '/images/mascots/merlin-idle.png',
    );
    await expect(notice(page).getByRole('button', { name: 'Dismiss market update' })).not.toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(store.requests.filter(request => request === 'POST /cart/products/1')).toHaveLength(1);
    await page.locator('#market').evaluate(market => market.scrollIntoView({ behavior: 'instant' }));
    await notice(page).evaluate(element => {
        for (const animation of element.getAnimations({ subtree: true })) {
            animation.pause();
            animation.currentTime = 430;
        }
    });
    await page.screenshot({ path: testInfo.outputPath('desktop-merlin-packing.png') });
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Our Story' }).click();
    await expect(notice(page)).toBeHidden();
    await expect(badge(page)).not.toHaveClass(/is-pulsing/);
});

test('failed additions leave the confirmed badge and never show packing feedback', async ({
    page,
    store,
}) => {
    await browseSignedIn(page);
    await page.route(/\/cart\/products\/1$/, route => route.fulfill({ json: {}, status: 503 }), { times: 1 });
    await add(page).first().click();
    await expect(page.getByRole('alert')).toContainText('Could not add this product');
    await expect(notice(page)).toBeHidden();
    await expect(badge(page)).toHaveText('0');
    await expect(badge(page)).not.toHaveClass(/is-pulsing/);
    expect(store.requests).not.toContain('POST /cart/products/1');
});

test('rapid additions reuse one notice and reduced motion retains a static confirmation', async ({
    page,
    store,
}) => {
    await browseSignedIn(page);
    await add(page).evaluateAll(buttons => buttons.forEach(button => button.click()));
    await expect(badge(page)).toHaveText('2');
    await expect(notice(page)).toHaveCount(1);
    await expect(notice(page).getByRole('status')).toHaveText('Merlin packed your Smartphone!');
    await expect(notice(page)).toHaveClass(/is-packing/);
    await page.reload();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(add(page).first()).toBeVisible();
    await add(page).evaluateAll(buttons => buttons.forEach(button => button.click()));
    await expect(badge(page)).toHaveText('4');
    await expect(notice(page)).toHaveCount(1);
    await expect(notice(page).getByRole('status')).toHaveText('Merlin packed your Smartphone!');
    await expect(notice(page).locator('.mascot-packing')).toBeHidden();
    await expect(notice(page)).not.toHaveClass(/is-packing/);
    await expect(badge(page)).not.toHaveClass(/is-pulsing/);
    await expect(page.locator('#errors .alert-success')).toHaveCount(0);
    expect(store.requests.filter(request => request.startsWith('POST /cart/'))).toEqual([
        'POST /cart/products/1',
        'POST /cart/products/2',
        'POST /cart/products/1',
        'POST /cart/products/2',
    ]);
});

test('sleeping mascot motion exists only while loading and respects reduced motion', async ({
    page,
    store,
}) => {
    for (const reducedMotion of ['no-preference', 'reduce']) {
        await page.emulateMedia({ reducedMotion });
        const response = await delayResponse(page, /\/products$/, store.products);
        if (reducedMotion === 'reduce') await page.reload();
        else await page.goto('/#market');
        await response.started;
        const loading = page.locator('.loading-state');
        try {
            await expect(loading).toBeVisible();
            await expect(loading.locator('img')).toHaveCSS(
                'animation-name',
                reducedMotion === 'reduce' ? 'none' : 'sleeping-breath',
            );
            if (reducedMotion === 'reduce') await expect(loading.locator('.loading-snores')).toBeHidden();
            else
                await expect(loading.locator('.loading-snores span').first()).toHaveCSS(
                    'animation-name',
                    'floating-z',
                );
        } finally {
            await response.release();
        }
        await expect(loading).toHaveCount(0);
        await expect(page.locator('.product')).toHaveCount(2);
    }
});

test('a newly placed order celebrates once and refresh and history do not replay it', async ({
    page,
    store,
}, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await browseSignedIn(page);
    await add(page).first().click();
    await expect(badge(page)).toHaveText('1');
    await cart(page).click();
    await page.getByRole('link', { name: 'Proceed to checkout' }).click();
    for (const [field, value] of Object.entries({
        address: '12 Maple Lane',
        city: 'Portland',
        state: 'OR',
        zip: '97201',
    })) {
        await page.locator('#checkout-form [name="' + field + '"]').fill(value);
    }
    await page.getByRole('button', { name: 'Place order' }).click();
    await expect(page.locator('.order-confirmation')).toContainText('Order #42');
    const paws = page.locator('.paw-celebration');
    await expect(paws.locator('span')).toHaveCount(8);
    await expect(paws).toHaveAttribute('aria-hidden', 'true');
    await paws.evaluate(element => {
        for (const animation of element.getAnimations({ subtree: true })) {
            animation.pause();
            animation.currentTime = 430;
        }
    });
    await page.screenshot({ path: testInfo.outputPath('desktop-paw-celebration.png') });
    await paws.evaluate(element =>
        element.getAnimations({ subtree: true }).forEach(animation => animation.play()),
    );
    await expect(paws).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.order-confirmation')).toContainText('Order #42');
    await expect(paws).toHaveCount(0);
    await page.getByRole('link', { name: 'View order' }).click();
    await expect(page.getByRole('heading', { name: 'Order #42' })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Your groceries are in good paws.' })).toBeVisible();
    await expect(paws).toHaveCount(0);
    expect(store.requests.filter(request => request === 'POST /orders')).toHaveLength(1);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('link', { name: 'Continue shopping' }).click();
    await add(page).first().click();
    await expect(badge(page)).toHaveText('1');
    await cart(page).click();
    await page.getByRole('link', { name: 'Proceed to checkout' }).click();
    await page.getByRole('button', { name: 'Place order' }).click();
    await expect(page.locator('.order-confirmation')).toContainText('Order #43');
    await expect(paws).toHaveCount(0);
});

test('mascot cards disclose quotes and the footer links to the developer profiles', async ({
    page,
    store,
}, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#about');
    const merlin = page.getByRole('button', { name: 'Merlin', exact: true });
    await merlin.press('Enter');
    await expect(merlin).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Quality control is my specialty.', { exact: false })).toBeVisible();
    await merlin.press('Space');
    await expect(merlin).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: 'Panzer', exact: true }).click();
    await expect(
        page.getByText('I was definitely not investigating that bag.', { exact: false }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Meet the developer' })).toBeVisible();
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText('Designed and developed by Andres Asencios');
    for (const [label, url] of [
        ['GitHub', 'https://github.com/AndresAsencios'],
        ['LinkedIn', 'https://www.linkedin.com/in/andres-asencios/'],
    ]) {
        const link = footer.getByRole('link', { name: new RegExp(label) });
        await expect(link).toHaveAttribute('href', url);
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    await page.screenshot({ path: testInfo.outputPath('desktop-developer-and-mascots.png'), fullPage: true });
    expect(store.requests).toEqual([]);
});

test('logo and exact-name search surprises can be dismissed without changing catalog results', async ({
    page,
    store,
}) => {
    store.products = [{ ...store.products[0], name: 'Merlin Apples' }, store.products[1]];
    await page.goto('/#about');
    const brand = page.locator('.brand');
    for (let i = 0; i < 4; i++) await brand.press('Enter');
    await expect(notice(page)).toBeHidden();
    await brand.press('Enter');
    await expect(page).toHaveURL(/#home$/);
    await expect(notice(page)).toContainText('Panzer found a secret spot.');
    await notice(page).getByRole('button', { name: 'Dismiss market update' }).click();
    await expect(notice(page)).toBeHidden();
    const search = page.getByRole('combobox', { name: 'Search groceries' });
    await search.fill('MERLIN');
    await search.press('Enter');
    await expect(page.getByRole('complementary', { name: 'Meet Merlin' })).toBeVisible();
    await expect(page.locator('.product h3')).toHaveText('Merlin Apples');
    await expect(page.locator('#results-count')).toHaveText('1 item');
    await page.getByRole('button', { name: 'Dismiss mascot profile' }).click();
    await expect(page.locator('.mascot-search')).toHaveCount(0);
    await expect(page.locator('.product h3')).toHaveText('Merlin Apples');
    await search.fill('Merlin App');
    await search.press('Enter');
    await expect(page.locator('.product h3')).toHaveText('Merlin Apples');
    await expect(page.locator('.mascot-search')).toHaveCount(0);
});

test('crossing ten confirmed units shows a single dismissible milestone', async ({ page, store }) => {
    await browseSignedIn(page);
    await add(page).first().click();
    await expect(badge(page)).toHaveText('1');
    await cart(page).click();
    const increase = page.getByRole('button', { name: /Increase quantity/ });
    const decrease = page.getByRole('button', { name: /Decrease quantity/ });
    await increase.evaluate(button => {
        for (let i = 0; i < 9; i++) button.click();
    });
    await expect(badge(page)).toHaveText('10');
    await expect(notice(page)).toHaveText(/going to need another bag/);
    await expect(notice(page).locator('.mascot-surprise')).toHaveAttribute(
        'src',
        '/images/illustrations/large-cart.png',
    );
    await notice(page).getByRole('button', { name: 'Dismiss market update' }).click();
    await decrease.click();
    await expect(badge(page)).toHaveText('9');
    await increase.click();
    await expect(badge(page)).toHaveText('10');
    await expect(notice(page)).toBeHidden();
    await page.reload();
    await expect(badge(page)).toHaveText('10');
    await expect(notice(page)).toBeHidden();
    expect(store.quantityWrites.at(-1)).toEqual({ id: 1, quantity: 10 });
});
