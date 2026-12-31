import { expect } from '@playwright/test';
import { test, signIn, accountAction } from './store.js';

const cartButton = page => page.getByRole('button', { name: /View Cart/ });
const cartTitle = page => page.getByRole('heading', { name: 'Cart', exact: true });
const removeJuice = page => page.getByRole('button', { name: 'Remove item: Juice, Whole Grain' });

async function fillCart(page) {
    await page.goto('/');
    await signIn(page);
    await page.locator('.add-button button').first().click();
    await page.locator('.add-button button').last().click();
    await expect(page.locator('#cart-items')).toHaveText('2');
    await expect(page.locator('.mascot-message')).toHaveText('Merlin packed your Smartphone!');
    await cartButton(page).click();
    await expect(page.locator('.cart-item')).toHaveCount(2);
}

test('removing one line preserves the other line and uses the returned cart', async ({ page, store }) => {
    await page.clock.install();
    store.discount = 0.1;
    await fillCart(page);
    const notifications = page.locator('#errors .alert-success');
    await expect(page.locator('#mascot-notice')).toBeHidden();
    await removeJuice(page).press('Enter');
    await expect(page.locator('.cart-item')).toHaveCount(1);
    await expect(page.locator('.cart-item')).toContainText('Smartphone');
    await expect(page.locator('.line-total')).toContainText('$359.99');
    await expect(page.locator('.cart-total')).toHaveText('Total: $359.99');
    await expect(page.locator('#cart-items')).toHaveText('1');
    await expect(notifications).toHaveText('Item removed from your cart.');
    await expect(notifications).toHaveCount(1);
    await page.clock.fastForward(4000);
    await expect(notifications).toHaveCount(0);
    const removePhone = page.getByRole('button', { name: 'Remove item: Smartphone, Imported' });
    await expect(removePhone).toBeFocused();
    await page.reload();
    await expect(page.locator('.cart-item')).toHaveCount(1);
    await expect(removePhone).toBeVisible();
    await removePhone.press('Enter');
    await expect(page.getByRole('heading', { name: 'Your shopping bag is empty.' })).toBeVisible();
    await expect(cartTitle(page)).toBeFocused();
    await expect(page.locator('#cart-items')).toHaveText('0');
    expect(store.requests.filter(request => request.startsWith('DELETE '))).toEqual([
        'DELETE /cart/products/1',
        'DELETE /cart/products/2',
    ]);
});

test('failed item removal preserves the line and allows retry', async ({ page, store }) => {
    await fillCart(page);
    store.removeStatus = 503;
    await removeJuice(page).click();
    await expect(page.getByRole('alert')).toContainText('Could not remove this item.');
    await expect(page.locator('.cart-item')).toHaveCount(2);
    await expect(page.locator('.cart-total')).toHaveText('Total: $403.24');
    await expect(page.locator('#cart-items')).toHaveText('2');
    await expect(removeJuice(page)).toBeEnabled();
    store.removeStatus = 200;
    await removeJuice(page).click();
    await expect(page.locator('.cart-item')).toHaveCount(1);
    await expect(page.locator('#cart-items')).toHaveText('1');
});

test('cart, profile and market search persist on refresh and in browser history', async ({ page, store }) => {
    await fillCart(page);
    await expect(page).toHaveURL(/#cart$/);
    await page.reload();
    await expect(cartTitle(page)).toBeVisible();
    await expect(page.locator('.cart-item')).toHaveCount(2);
    await accountAction(page, 'My Profile');
    await expect(page).toHaveURL(/#profile$/);
    await expect(page.locator('#firstName')).toHaveValue('alpha');
    await page.reload();
    await expect(page.locator('#firstName')).toHaveValue('alpha');
    await page.goBack();
    await expect(cartTitle(page)).toBeVisible();
    await expect(page.locator('#firstName')).toHaveCount(0);
    await page.goForward();
    await expect(page.locator('#firstName')).toHaveValue('alpha');

    const search = page.getByRole('combobox', { name: 'Search groceries' });
    await search.fill('Juice');
    await search.press('Enter');
    await expect(page).toHaveURL(/#market\?q=Juice$/);
    await expect(page.locator('.product h3')).toHaveText('Juice');
    await page.reload();
    await expect(search).toHaveValue('Juice');
    await expect(page.locator('.product h3')).toHaveText('Juice');
    await page.goBack();
    await expect(page.locator('#firstName')).toHaveValue('alpha');
    await page.goForward();
    await expect(page.locator('.product h3')).toHaveText('Juice');
    expect(store.requests).toContain('GET /profile');
});

test('signed-out deep links are gated and sign-in resumes the requested route', async ({ page, store }) => {
    await page.goto('/#profile');
    await expect(page.getByRole('heading', { name: 'Sign in to view your profile' })).toBeVisible();
    await expect(page.locator('#firstName')).toHaveCount(0);
    await page.evaluate(() => {
        location.hash = 'cart';
    });
    await expect(page.getByRole('heading', { name: 'Sign in to view your cart' })).toBeVisible();
    await expect(page.locator('.cart-summary')).toHaveCount(0);
    expect(store.requests).not.toContain('GET /profile');
    expect(store.requests).not.toContain('GET /cart');
    await signIn(page);
    await expect(page).toHaveURL(/#cart$/);
    await expect(cartTitle(page)).toBeVisible();

    await accountAction(page, 'My Profile');
    await expect(page.locator('#firstName')).toHaveValue('alpha');
    await accountAction(page, 'Logout');
    await expect(page.locator('#firstName')).toHaveCount(0);
    const requestCount = store.requests.filter(request => request === 'GET /cart').length;
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Sign in to view your cart' })).toBeVisible();
    await expect(page.locator('.cart-summary')).toHaveCount(0);
    expect(store.requests.filter(request => request === 'GET /cart')).toHaveLength(requestCount);
});
