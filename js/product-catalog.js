import { api } from './config.js';
import { productView, selectPhoto } from './storefront.js';
import axios from 'axios';

export const photos = axios
    .get('./images/products/photos.json', { timeout: 5000 })
    .then(({ data }) => new Set(data.filter(name => /^[\w-]+\.jpg$/i.test(name))))
    .catch(() => new Set());

let products = [];
let pending;
let loaded = false;

export function catalogProducts() {
    return products;
}

export async function fetchProducts(query = '', refresh = false) {
    if (!query && pending) return pending;
    if (!query && loaded && !refresh) return products;
    const request = Promise.all([api.get('/products' + (query ? '?' + query : '')), photos]).then(
        ([{ data }, manifest]) =>
            data.map(product => productView(product, selectPhoto(manifest, product.imageUrl))),
    );
    if (query) return request;
    pending = request
        .then(result => {
            products = result;
            loaded = true;
            return result;
        })
        .finally(() => {
            pending = undefined;
        });
    return pending;
}
