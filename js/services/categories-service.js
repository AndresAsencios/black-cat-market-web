import { api } from '../config.js';
import { notify } from '../template-builder.js';

class CategoryService {
    async getAllCategories(current) {
        try {
            const { data } = await api.get('/categories');
            if (!current()) return;
            const select = document.getElementById('category-select');
            data.forEach(category => select.add(new Option(category.name, category.categoryId)));
        } catch {
            if (current()) notify('Could not load categories. Try Home again.');
        }
    }
}

export const categoryService = new CategoryService();
