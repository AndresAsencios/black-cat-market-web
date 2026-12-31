import { api } from '../config.js';
import { notify } from '../template-builder.js';

const icons = new Map([
    ['fresh produce', 'fresh-produce'],
    ['dairy & eggs', 'dairy-eggs'],
    ['pantry staples', 'pantry-staples'],
]);

class CategoryService {
    names = new Map();

    async getAllCategories(current) {
        try {
            const { data } = await api.get('/categories');
            if (!current()) return;
            this.names = new Map(data.map(({ categoryId, name }) => [categoryId, name]));
            const select = document.getElementById('category-select');
            const categories = document.getElementById('categories');
            data.forEach(({ name, categoryId }) => {
                select.add(new Option(name, categoryId));
                const button = document.createElement('button');
                button.dataset.category = categoryId;
                button.setAttribute('aria-pressed', 'false');
                const image = new Image();
                image.alt = '';
                const icon = icons.get(name.trim().toLowerCase()) || 'all';
                image.src = '/images/icons/category-' + icon + '.svg';
                button.append(image, name);
                categories.append(button);
            });
        } catch {
            if (current()) notify('Could not load categories. Try Home again.');
        }
    }
}

export const categoryService = new CategoryService();
