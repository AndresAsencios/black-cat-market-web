class ProductService {
    photos = axios.get('./images/products/photos.json', {timeout: 5000})
        .then(({data}) => new Set(data.filter(name => /^[\w-]+\.jpg$/i.test(name))))
        .catch(() => new Set());

    revision = 0;

    async search(initialLoad = false) {
        const content = document.getElementById('content');
        const revision = ++this.revision;
        const current = () => content.isConnected && revision === this.revision;
        content.textContent = 'Loading products...';
        try {
            const query = initialLoad ? '' : productQuery();
            const [{data}, photos] = await Promise.all([
                api.get('/products' + (query ? '?' + query : '')), this.photos
            ]);
            if (!current()) return;
            if (initialLoad) initializePriceRange(data);
            const products = data.map(product => ({
                ...product,
                imageUrl: photos.has(product.imageUrl) ? product.imageUrl : 'no-image.jpg'
            }));
            if (!await templateBuilder.build('product', {products}, 'content', current)) {
                if (current()) content.textContent = 'Products unavailable.';
                return;
            }
            content.querySelectorAll('.product').forEach((card, index) => {
                const product = products[index];
                const image = card.querySelector('img');
                image.addEventListener('click', () => showImageDetailForm(product.name, image.src));
                card.querySelector('button').addEventListener('click', () => cartService.addToCart(product.productId));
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

const productService = new ProductService();
