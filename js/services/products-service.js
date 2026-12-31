import { initializePriceRange, productQuery } from '../filter.js';
import { showImageDetailForm } from '../product-images.js';
import { fetchProducts } from '../product-catalog.js';
import { favoriteIds, syncFavorites } from '../favorites.js';
import { templateBuilder } from '../template-builder.js';
import { userService } from './user-service.js';
import { startLoading } from '../loading-state.js';

const orders = {
    featured: (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)),
    low: (a, b) => a.price - b.price,
    high: (a, b) => b.price - a.price,
    name: (a, b) => a.name.localeCompare(b.name),
};
const mascots = new Map([
    ['merlin', { name: 'Merlin', role: 'Chief Market Officer', image: '/images/mascots/merlin-idle.png' }],
    ['panzer', { name: 'Panzer', role: 'Chief Curiosity Officer', image: '/images/mascots/panzer-idle.png' }],
]);

function showCatalogError(content) {
    const state = document.createElement('div');
    state.className = 'state brand-state';
    state.setAttribute('role', 'alert');
    const image = new Image();
    image.className = 'brand-state-art';
    image.alt = 'Panzer tangled in yarn';
    image.src = '/images/illustrations/error-yarn.png';
    const title = document.createElement('h3');
    title.textContent = "Well, that's a catastrophe.";
    const message = document.createElement('p');
    message.textContent = 'Could not load products.';
    const retry = document.createElement('button');
    retry.className = 'control';
    retry.dataset.action = 'loadHome';
    retry.textContent = 'Reload market';
    state.append(image, title, message, retry);
    content.replaceChildren(state);
}

class ProductService {
    revision = 0;
    term = '';
    results = null;
    renderedTerm = '';
    dismissedMascot = false;

    async search(initialLoad = false) {
        const content = document.getElementById('content');
        const revision = ++this.revision;
        const current = () => content.isConnected && revision === this.revision;
        this.results = null;
        document.getElementById('results-count').textContent = '';
        content.replaceChildren();
        const stopLoading = startLoading(content, current, 'Fetching your groceries…');
        try {
            const query = initialLoad ? '' : productQuery();
            const data = await fetchProducts(query, true);
            if (!current()) return;
            if (initialLoad) {
                initializePriceRange(data);
                const picks = data.filter(product => product.featured).slice(0, 3);
                if (picks.length) {
                    const target = document.getElementById('home-picks');
                    templateBuilder
                        .build(
                            'home-picks',
                            { hasPicks: true, picks },
                            'home-picks',
                            () => target.isConnected,
                        )
                        .then(built => {
                            if (built) target.hidden = false;
                        });
                }
            }
            this.results = data;
            await this.refresh();
        } catch {
            if (current()) {
                showCatalogError(content);
            }
        } finally {
            stopLoading();
        }
    }

    // Filter names and sort only the latest server response, without changing the API query.
    async refresh() {
        if (!this.results) return;
        const content = document.getElementById('content');
        const revision = ++this.revision;
        const current = () => content.isConnected && revision === this.revision;
        const term = this.term.toLowerCase();
        if (this.renderedTerm !== term) this.dismissedMascot = false;
        this.renderedTerm = term;
        const mascot = this.dismissedMascot ? undefined : mascots.get(term);
        const products = this.results.filter(product => product.name.toLowerCase().includes(term));
        products.sort(orders[document.getElementById('sort').value]);
        const query = document.getElementById('query');
        query.hidden = !term;
        query.querySelector('span').textContent = 'Search: ' + this.term;
        if (!(await templateBuilder.build('product', { products, mascot }, 'content', current))) {
            if (current()) showCatalogError(content);
            return;
        }
        document.getElementById('results-count').textContent =
            products.length + (products.length === 1 ? ' item' : ' items');
        const mascotCard = content.querySelector('.mascot-search');
        mascotCard?.querySelector('button').addEventListener('click', () => {
            this.dismissedMascot = true;
            mascotCard.remove();
            document.getElementById('market').focus({ preventScroll: true });
        });
        this.bindCards(content, products);
    }

    bindCards(content, products) {
        content.querySelectorAll('.product').forEach((card, index) => {
            const product = products[index];
            const image = card.querySelector('img');
            card.querySelector('.photo').addEventListener('click', () =>
                showImageDetailForm(product, image.src),
            );
        });
        this.enableButtons();
        syncFavorites();
    }

    async showFavorites(current, refresh = true) {
        try {
            const catalog = favoriteIds().size ? await fetchProducts('', refresh) : [];
            if (!current()) return;
            const ids = favoriteIds();
            const products = catalog.filter(product => ids.has(product.productId));
            const empty = products.length
                ? ''
                : ids.size
                  ? 'Your saved products are unavailable.'
                  : 'No favorites yet.';
            if (!(await templateBuilder.build('favorites', { empty }, 'main', current))) return;
            if (
                products.length &&
                (await templateBuilder.build(
                    'product',
                    { products, favorites: true },
                    'favorites-products',
                    current,
                ))
            ) {
                this.bindCards(document.getElementById('favorites-products'), products);
            }
        } catch {
            if (current()) await templateBuilder.build('favorites', { failed: true }, 'main', current);
        }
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
