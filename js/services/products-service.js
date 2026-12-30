import { api } from '../config.js';
import { initializePriceRange, productQuery } from '../filter.js';
import { photos, showImageDetailForm } from '../product-images.js';
import { selectPhoto } from '../storefront.js';
import { templateBuilder } from '../template-builder.js';
import { cartService } from './shoppingcart-service.js';
import { userService } from './user-service.js';

class ProductService {
    revision = 0;

    async search(initialLoad = false) {
        const content = document.getElementById('content');
        const revision = ++this.revision;
        const current = () => content.isConnected && revision === this.revision;
        content.textContent = 'Loading products...';
        try {
            const query = initialLoad ? '' : productQuery();
            const [{ data }, manifest] = await Promise.all([
                api.get('/products' + (query ? '?' + query : '')),
                photos,
            ]);
            if (!current()) return;
            if (initialLoad) initializePriceRange(data);
            const products = data.map(product => ({
                ...product,
                imageUrl: selectPhoto(manifest, product.imageUrl),
            }));
            if (!(await templateBuilder.build('product', { products }, 'content', current))) {
                if (current()) content.textContent = 'Products unavailable.';
                return;
            }
            content.querySelectorAll('.product').forEach((card, index) => {
                const product = products[index];
                const image = card.querySelector('img');
                image.addEventListener('click', () => showImageDetailForm(product.name, image.src));
                card.querySelector('button').addEventListener('click', () =>
                    cartService.addToCart(product.productId),
                );
            });
            this.enableButtons();
        } catch {
            if (current()) content.textContent = 'Could not load products. Try Home again.';
        }
    }

    enableButtons() {
        document.querySelectorAll('.add-button').forEach(button => {
            button.classList.toggle('invisible', !userService.isLoggedIn());
        });
    }
}

export const productService = new ProductService();
