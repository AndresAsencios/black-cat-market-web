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

function account(username, password = 'fixture') {
    const claims = Buffer.from(
        JSON.stringify({ sub: username, exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString('base64url');
    return {
        username,
        password,
        token: 'stub.' + claims + '.test',
        profile: { firstName: username },
        items: {},
        orders: [],
    };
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
            checkoutStatus: 201,
            ordersStatus: 200,
            registrations: [],
            products: [juice, phone],
        };
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', async route => {
            const request = route.request();
            const url = new URL(request.url());
            const path = url.pathname;
            const method = request.method();
            const auth = request.headers().authorization;
            const protectedPath = /^\/(cart|profile|orders)(\/|$)/.test(path);
            if (Boolean(auth) !== protectedPath) errors.push('Unexpected authorization state on ' + path);
            if (
                url.origin === baseURL &&
                !protectedPath &&
                !['/categories', '/products', '/login', '/register'].includes(path)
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
                if (!customer || password !== customer.password) return reply({}, 401);
                return reply({ user: { username }, token: customer.token });
            }
            if (key === 'POST /register') {
                const { username, password, confirmPassword, role } = request.postDataJSON();
                store.registrations.push({ username, role });
                if (
                    !username ||
                    !password ||
                    password !== confirmPassword ||
                    customers.some(c => c.username === username)
                ) {
                    return reply({}, 400);
                }
                if (role !== 'ROLE_USER') return reply({}, 403);
                customers.push(account(username, password));
                return reply({ username, authorities: [{ name: 'ROLE_USER' }] }, 201);
            }
            if (!protectedPath) {
                errors.push('Unexpected external request ' + path);
                return route.abort();
            }
            const customer = customers.find(c => auth === 'Bearer ' + c.token);
            if (!customer) return reply({}, 401);
            if (path === '/profile') {
                if (store.profileStatus !== 200) return reply({}, store.profileStatus);
                if (method === 'PUT') customer.profile = { ...customer.profile, ...request.postDataJSON() };
                return reply(customer.profile);
            }
            if (key === 'GET /orders') {
                if (store.ordersStatus !== 200) return reply({}, store.ordersStatus);
                return reply(customer.orders.map(({ order }) => order));
            }
            if (path.startsWith('/orders/')) {
                const orderId = Number(path.split('/').at(-1));
                const details = customer.orders.find(entry => entry.order.orderId === orderId);
                return details ? reply(details) : reply({}, 404);
            }
            if (key === 'POST /orders') {
                if (request.postData() !== null) errors.push('Checkout unexpectedly sent a request body');
                if (store.checkoutStatus !== 201) return reply({}, store.checkoutStatus);
                const { address, city, state, zip } = customer.profile;
                if (![address, city, state, zip].every(Boolean) || !Object.keys(customer.items).length)
                    return reply({}, 400);
                const orderId = 42 + customers.reduce((count, c) => count + c.orders.length, 0);
                const order = {
                    orderId,
                    date: '2026-10-01T14:30:00',
                    address,
                    city,
                    state,
                    zip,
                    shippingAmount: 0,
                };
                const lineItems = Object.values(customer.items).map(({ product, quantity }, index) => ({
                    orderLineItemId: index + 1,
                    orderId,
                    productId: product.productId,
                    salesPrice: product.price,
                    quantity,
                    discount: Number((product.price * quantity * store.discount).toFixed(2)),
                }));
                const total = lineItems.reduce(
                    (sum, item) => sum + item.salesPrice * item.quantity - item.discount,
                    0,
                );
                customer.orders.push({ order, lineItems, total });
                customer.items = {};
                return reply(order, 201);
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

export async function accountAction(page, name) {
    const account = page.locator('.customer-account');
    if ((await account.getAttribute('open')) === null) await account.locator('summary').click();
    await account.getByText(name, { exact: true }).click();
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
