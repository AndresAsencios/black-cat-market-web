class CategoryService {
    async getAllCategories(current) {
        try {
            const {data} = await api.get('/categories');
            if (!current()) return;
            const select = document.getElementById('category-select');
            data.forEach(category => select.add(new Option(category.name, category.categoryId)));
        } catch {
            if (current()) notify('Could not load categories. Try Home again.');
        }
    }
}

const categoryService = new CategoryService();
