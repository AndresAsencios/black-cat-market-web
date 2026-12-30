function initializePriceRange(products) {
    const min = document.getElementById('min-price');
    const max = document.getElementById('max-price');
    // Keep whole-dollar steps and include the most expensive fractional price.
    const ceiling = products.reduce((limit, product) => Math.max(limit, Math.ceil(product.price)), 0);
    min.max = max.max = String(ceiling);
    max.value = max.max;
    document.getElementById('max-price-display').textContent = max.value;
    max.closest('.filter-box').inert = false;
}

function applyFilters(changed) {
    const min = document.getElementById('min-price');
    const max = document.getElementById('max-price');
    if (+min.value > +max.value) {
        if (changed === min) max.value = min.value;
        else min.value = max.value;
    }
    document.getElementById('min-price-display').textContent = min.value;
    document.getElementById('max-price-display').textContent = max.value;
    productService.search();
}

function productQuery() {
    const params = new URLSearchParams();
    const category = document.getElementById('category-select').value;
    const type = document.getElementById('subcategory-select').value;
    const min = document.getElementById('min-price');
    const max = document.getElementById('max-price');
    if (category !== '0') params.set('cat', category);
    if (type) params.set('subCategory', type);
    if (min.value !== min.min) params.set('minPrice', min.value);
    if (max.value !== max.max) params.set('maxPrice', max.value);
    return params.toString();
}
