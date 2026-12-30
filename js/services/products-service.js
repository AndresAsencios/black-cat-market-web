import { api } from '../config.js';
import { initializePriceRange, productQuery } from '../filter.js';
import { photos, showImageDetailForm } from '../product-images.js';
import { selectPhoto, displayPrice } from '../storefront.js';
import { templateBuilder } from '../template-builder.js';
import { cartService } from './shoppingcart-service.js';
import { userService } from './user-service.js';

const orders = {
    featured: (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)),
    low: (a, b) => a.price - b.price,
    high: (a, b) => b.price - a.price,
    name: (a, b) => a.name.localeCompare(b.name),
};

function catalogState(content, failed = false) {
    const state = document.createElement('div');
    state.className = 'state';
    state.setAttribute('role', failed ? 'alert' : 'status');
    const image = new Image();
    image.alt = '';
    image.src = '/images/illustrations/' + (failed ? 'error-yarn.png' : 'loading-sleep.png');
    state.append(image, failed ? 'Could not load products.' : 'Loading products…');
    if (failed) {
        const retry = document.createElement('button');
        retry.className = 'text-action';
        retry.dataset.action = 'loadHome';
        retry.textContent = 'Reload market';
        state.append(retry);
    }
    content.replaceChildren(state);
}

class ProductService {
    revision = 0;
    term = '';
    results = null;

    async search(initialLoad = false) {
        const content = document.getElementById('content');
        const revision = ++this.revision;
        const current = () => content.isConnected && revision === this.revision;
        this.results = null;
        document.getElementById('results-count').textContent = '';
        catalogState(content);
        try {
            const query = initialLoad ? '' : productQuery();
            const [{ data }, manifest] = await Promise.all([
                api.get('/products' + (query ? '?' + query : '')),
                photos,
            ]);
            if (!current()) return;
            if (initialLoad) initializePriceRange(data);
            this.results = data.map(product => ({
                ...product,
                imageUrl: selectPhoto(manifest, product.imageUrl),
                displayPrice: displayPrice(product.price),
                unavailable: product.stock != null && Number(product.stock) <= 0,
            }));
            await this.refresh();
        } catch {
            if (current()) {
                catalogState(content, true);
            }
        }
    }

    // Filter names and sort only the latest server response, without changing the API query.
    async refresh() {
        if (!this.results) return;
        const content = document.getElementById('content');
        const revision = ++this.revision;
        const current = () => content.isConnected && revision === this.revision;
        const term = this.term.toLowerCase();
        const products = this.results.filter(product => product.name.toLowerCase().includes(term));
        products.sort(orders[document.getElementById('sort').value]);
        const query = document.getElementById('query');
        query.hidden = !term;
        query.querySelector('span').textContent = 'Search: ' + this.term;
        if (!(await templateBuilder.build('product', { products }, 'content', current))) {
            if (current()) catalogState(content, true);
            return;
        }
        document.getElementById('results-count').textContent =
            products.length + (products.length === 1 ? ' item' : ' items');
        content.querySelectorAll('.product').forEach((card, index) => {
            const product = products[index];
            const image = card.querySelector('img');
            card.querySelector('.photo').addEventListener('click', () =>
                showImageDetailForm(product.name, image.src),
            );
            card.querySelector('.add-button button')?.addEventListener('click', () =>
                cartService.addToCart(product.productId),
            );
        });
        this.enableButtons();
    }

    enableButtons() {
        const signedIn = userService.isLoggedIn();
        document.querySelectorAll('.add-button').forEach(button => {
            button.hidden = !signedIn;
        });
        document.querySelectorAll('.guest-add').forEach(button => {
            button.hidden = signedIn;
        });
    }
}

export const productService = new ProductService();
