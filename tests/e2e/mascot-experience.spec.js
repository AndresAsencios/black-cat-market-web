import { expect } from '@playwright/test';
import { delayResponse, signIn, test } from './store.js';

const footer = page => page.getByRole('navigation', { name: 'Footer' });
const mainNav = page => page.getByRole('navigation', { name: 'Main' });

test('Our Story identifies the twins and survives refresh and browser navigation', async ({
    page,
    store,
}, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await mainNav(page).getByRole('link', { name: 'Our Story' }).press('Enter');
    await expect(page).toHaveURL(/#about$/);
    await expect(page.getByRole('heading', { name: 'Our Story' })).toBeVisible();
    await expect(page.locator('#main')).toBeFocused();
    await expect(mainNav(page).getByRole('link', { name: 'Our Story' })).toHaveAttribute(
        'aria-current',
        'location',
    );
    const merlin = page.getByRole('article', { name: 'Merlin' });
    const panzer = page.getByRole('article', { name: 'Panzer' });
    await expect(merlin).toContainText('Chief Market Officer');
    await expect(panzer).toContainText('Chief Curiosity Officer');
    await expect(merlin.getByRole('img')).toHaveAttribute('src', '/images/mascots/merlin-idle.png');
    await expect(panzer.getByRole('img')).toHaveAttribute('src', '/images/mascots/panzer-idle.png');
    await expect(page.getByAltText(/Panzer on the left and Merlin on the right/)).toHaveAttribute(
        'src',
        '/images/mascots/cats-duo-reference.png',
    );
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Meet the twins' })).toBeVisible();
    await page
        .locator('.story-page img')
        .evaluateAll(images => Promise.all(images.map(image => image.decode())));
    await page.screenshot({ path: testInfo.outputPath('desktop-our-story.png'), fullPage: true });
    await page.getByRole('link', { name: 'Return to shopping' }).click();
    await expect(page.locator('#market')).toBeFocused();
    await expect(page.locator('.product')).toHaveCount(store.products.length);
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Our Story' })).toBeVisible();
    await page.goForward();
    await expect(page.locator('#market')).toBeFocused();
});

test('the shared footer links to public pages and gates private pages', async ({ page, store }) => {
    await page.goto('/#about');
    const siteFooter = page.getByRole('contentinfo');
    await expect(siteFooter.getByRole('img', { name: 'Black Cat Market' })).toHaveAttribute(
        'src',
        '/images/brand/logo-horizontal-dark.svg',
    );
    await expect(siteFooter).toContainText('Good food. Good fortune.');
    await expect(siteFooter).toContainText('Made with love and a little cat hair.');
    await expect(siteFooter).toContainText('© ' + new Date().getFullYear());
    await footer(page).getByRole('link', { name: 'Home', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Good food. Good fortune.' })).toBeVisible();
    await footer(page).getByRole('link', { name: 'Shop', exact: true }).click();
    await expect(page.locator('#market')).toBeFocused();
    await footer(page).getByRole('link', { name: 'Our Story' }).click();
    await expect(page.getByRole('heading', { name: 'Our Story' })).toBeVisible();

    for (const [link, gate] of [
        ['Profile', 'profile'],
        ['Cart', 'cart'],
        ['Order History', 'orders'],
    ]) {
        await footer(page).getByRole('link', { name: link, exact: true }).click();
        await expect(page.getByRole('heading', { name: 'Sign in to view your ' + gate })).toBeVisible();
    }
    expect(store.requests.filter(request => /^GET \/(profile|cart|orders)$/.test(request))).toHaveLength(0);
    await signIn(page);
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
    await footer(page).getByRole('link', { name: 'Profile' }).click();
    await expect(page.locator('#firstName')).toHaveValue('alpha');
    await footer(page).getByRole('link', { name: 'Cart', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Your shopping bag is empty.' })).toBeVisible();
});

test('the market skips loading artwork for quick requests and shows it while a request is pending', async ({
    page,
    store,
}) => {
    await page.clock.install({ time: new Date('2026-10-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-10-01T00:01:00Z'));
    await page.addInitScript(() => {
        window.loadingArtworkSeen = false;
        new MutationObserver(records => {
            if (
                records.some(record => [...record.addedNodes].some(node => node.matches?.('.loading-state')))
            ) {
                window.loadingArtworkSeen = true;
            }
        }).observe(document, { subtree: true, childList: true });
    });

    await page.goto('/#market');
    await expect(page.locator('.product')).toHaveCount(store.products.length);
    await page.clock.runFor(250);
    expect(await page.evaluate(() => window.loadingArtworkSeen)).toBe(false);

    const started = Promise.withResolvers();
    const finish = Promise.withResolvers();
    await page.route(
        /\/products$/,
        async route => {
            started.resolve();
            await finish.promise;
            await route.fulfill({ status: 503 });
        },
        { times: 1 },
    );
    await page.reload();
    await started.promise;
    try {
        await expect(page.locator('.loading-state')).toHaveCount(0);
        await page.clock.runFor(250);
        const loading = page.locator('.loading-state');
        await expect(loading).toContainText('Fetching your groceries…');
        await expect(loading).toBeVisible();
        await expect(loading.locator('img')).toHaveAttribute(
            'src',
            '/images/illustrations/loading-sleep.png',
        );
        await expect(page.getByText('No products match these filters.')).toHaveCount(0);
    } finally {
        finish.resolve();
    }
    await expect(page.locator('.loading-state')).toHaveCount(0);
    await expect(page.getByRole('alert')).toContainText('Could not load products.');
    await expect(page.getByAltText('Panzer tangled in yarn')).toBeVisible();
    await expect(page.getByText('No products match these filters.')).toHaveCount(0);
    await page.clock.resume();
    await page.getByRole('button', { name: 'Reload market' }).click();
    await expect(page.locator('.product')).toHaveCount(store.products.length);
});

test('private loading artwork is removed when navigating away from a pending request', async ({
    page,
    store,
}) => {
    await page.goto('/#about');
    await signIn(page);
    const profile = await delayResponse(page, /\/profile$/, { firstName: 'Delayed profile' });
    await footer(page).getByRole('link', { name: 'Profile' }).click();
    await profile.started;
    await expect(page.getByRole('status').filter({ hasText: 'Loading your profile' })).toBeVisible();
    await mainNav(page).getByRole('link', { name: 'Our Story' }).click();
    await profile.release();
    await expect(page.getByRole('heading', { name: 'Our Story' })).toBeVisible();
    await expect(page.locator('.loading-state, #firstName')).toHaveCount(0);
    expect(store.requests).not.toContain('POST /orders');
});

test('unknown hashes show a branded 404 with usable recovery links', async ({ page, store }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#orders/17/extra');
    await expect(page.getByRole('heading', { name: "Well, that's a catastrophe." })).toBeVisible();
    await expect(page.getByText('Page not found.')).toBeVisible();
    await expect(page.getByAltText('Panzer tangled in yarn')).toHaveAttribute(
        'src',
        '/images/illustrations/error-yarn.png',
    );
    expect(store.requests).not.toContain('GET /orders/17');
    await page.screenshot({ path: testInfo.outputPath('desktop-not-found.png'), fullPage: true });
    await page.reload();
    await expect(page.getByText('Page not found.')).toBeVisible();
    await page.getByRole('link', { name: 'Browse the market' }).click();
    await expect(page.locator('.product')).toHaveCount(store.products.length);
    await page.goBack();
    await expect(page.getByText('Page not found.')).toBeVisible();
    await page.getByRole('link', { name: 'Return home' }).click();
    await expect(page.getByRole('heading', { name: 'Good food. Good fortune.' })).toBeVisible();
});
