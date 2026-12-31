import { test as base, expect } from '@playwright/test';

export const juice = {
    productId: 1,
    name: 'Juice',
    price: 3.25,
    categoryId: 1,
    subCategory: 'Whole Grain',
    imageUrl: 'juice.jpg',
    description: '<b>Fresh</b> & {{name}}',
};
export const phone = {
    productId: 2,
    name: 'Smartphone',
    price: 399.99,
    categoryId: 2,
    subCategory: 'Imported',
    imageUrl: 'smartphone.jpg',
    description: 'Fixture',
};

function account(username) {
    const claims = Buffer.from(
        JSON.stringify({ sub: username, exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString('base64url');
    return { username, token: 'stub.' + claims + '.test', profile: { firstName: username }, items: {} };
}

// Each browser context gets isolated, in-memory customers. No API traffic leaves Playwright.
export const test = base.extend({
    store: async ({ page, baseURL }, use) => {
        const errors = [];
        const customers = [account('alpha'), account('beta')];
        const store = {
            requests: [],
            quantityWrites: [],
            quantityStatus: 200,
            cartStatus: 200,
            removeStatus: 200,
            discount: 0,
            profileStatus: 200,
            products: [juice, phone],
        };
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', async route => {
            const request = route.request();
            const url = new URL(request.url());
            const path = url.pathname;
            const method = request.method();
            const auth = request.headers().authorization;
            const protectedPath = /^\/(cart|profile)(\/|$)/.test(path);
            if (Boolean(auth) !== protectedPath) errors.push('Unexpected authorization state on ' + path);
            if (
                url.origin === baseURL &&
                !protectedPath &&
                !['/categories', '/products', '/login'].includes(path)
            ) {
                return route.continue();
            }

            const key = method + ' ' + path;
            store.requests.push(key);
            const reply = (json, status = 200) => route.fulfill({ json, status });
            if (key === 'GET /categories')
                return reply([
                    { categoryId: 1, name: 'Grocery' },
                    { categoryId: 2, name: 'Electronics' },
                ]);
            if (key === 'GET /products') {
                const params = url.searchParams;
                const result = store.products.filter(
                    p =>
                        (!params.has('cat') || p.categoryId === Number(params.get('cat'))) &&
                        (!params.has('subCategory') || p.subCategory === params.get('subCategory')) &&
                        (!params.has('minPrice') || p.price >= Number(params.get('minPrice'))) &&
                        (!params.has('maxPrice') || p.price <= Number(params.get('maxPrice'))),
                );
                return reply(result);
            }
            if (key === 'POST /login') {
                const { username, password } = request.postDataJSON();
                const customer = customers.find(c => c.username === username);
                if (!customer || password !== 'fixture') return reply({}, 401);
                return reply({ user: { username }, token: customer.token });
            }
            if (!protectedPath) {
                errors.push('Unexpected external request ' + path);
                return route.abort();
            }
            const customer = customers.find(c => auth === 'Bearer ' + c.token);
            if (!customer) return reply({}, 401);
            if (path === '/profile') {
                if (store.profileStatus !== 200) return reply({}, store.profileStatus);
                if (method === 'PUT') customer.profile = request.postDataJSON();
                return reply(customer.profile);
            }
            if (key === 'GET /cart' && store.cartStatus !== 200) return reply({}, store.cartStatus);
            if (key === 'DELETE /cart') customer.items = {};
            const items = customer.items;
            const id = Number(path.split('/').at(-1));
            if (method === 'DELETE' && path !== '/cart') {
                if (store.removeStatus !== 200) return reply({}, store.removeStatus);
                delete items[id];
            }
            if (method === 'POST') {
                const product = store.products.find(p => p.productId === id);
                items[id] ??= { quantity: 0, product };
                items[id].quantity++;
            }
            if (method === 'PUT') {
                const { quantity } = request.postDataJSON();
                store.quantityWrites.push({ id, quantity });
                if (store.quantityStatus !== 200) return reply({}, store.quantityStatus);
                if (!Number.isInteger(quantity) || quantity < 1) return reply({}, 400);
                if (!items[id]) return reply({}, 404);
                items[id].quantity = quantity;
            }
            const cartItems = Object.fromEntries(
                Object.entries(items).map(([id, item]) => [
                    id,
                    {
                        ...item,
                        lineTotal: Number(
                            (item.product.price * item.quantity * (1 - store.discount)).toFixed(2),
                        ),
                    },
                ]),
            );
            const total = Object.values(cartItems).reduce((sum, item) => sum + item.lineTotal, 0);
            return reply({ items: cartItems, total }, method === 'POST' ? 201 : 200);
        });
        await use(store);
        expect(errors).toEqual([]);
    },
});

export async function signIn(page, username = 'alpha') {
    await page.getByRole('link', { name: 'login' }).click();
    await page.locator('#username').fill(username);
    await page.locator('#password').fill('fixture');
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    await expect(page.locator('#header-user')).toContainText(username);
}

// Hold one response until the test has navigated or changed sessions.
export async function delayResponse(page, pattern, json) {
    const started = Promise.withResolvers();
    const gate = Promise.withResolvers();
    await page.route(
        pattern,
        async route => {
            started.resolve();
            await gate.promise;
            await route.fulfill({ json });
        },
        { times: 1 },
    );
    return {
        started: started.promise,
        async release() {
            const finished = page.waitForEvent('requestfinished', r => pattern.test(r.url()));
            gate.resolve();
            await finished;
            await page.evaluate(
                () =>
                    new Promise(resolve =>
                        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
                    ),
            );
        },
    };
}
