export function priceCeiling(products) {
    // Include fractional prices while retaining whole-dollar slider steps.
    return products.reduce((limit, product) => Math.max(limit, Math.ceil(product.price)), 0);
}

export function initializePriceRange(products) {
    const min = document.getElementById('min-price');
    const max = document.getElementById('max-price');
    min.max = max.max = String(priceCeiling(products));
    max.value = max.max;
    document.getElementById('max-price-display').textContent = max.value;
    max.closest('.filter-box').inert = false;
}

export function validatePrices(min, max, changed) {
    if (Number(min) <= Number(max)) return [min, max];
    return changed === 'min-price' ? [min, min] : [max, max];
}

export function applyFilters(changed) {
    const min = document.getElementById('min-price');
    const max = document.getElementById('max-price');
    [min.value, max.value] = validatePrices(min.value, max.value, changed.id);
    document.getElementById('min-price-display').textContent = min.value;
    document.getElementById('max-price-display').textContent = max.value;
}

export function buildQuery({ category, type, min, max, ceiling }) {
    const params = new URLSearchParams();
    if (category !== '0') params.set('cat', category);
    if (type) params.set('subCategory', type);
    if (min !== '0') params.set('minPrice', min);
    if (max !== ceiling) params.set('maxPrice', max);
    return params.toString();
}

export function productQuery() {
    const max = document.getElementById('max-price');
    return buildQuery({
        category: document.getElementById('category-select').value,
        type: document.getElementById('subcategory-select').value,
        min: document.getElementById('min-price').value,
        max: max.value,
        ceiling: max.max,
    });
}
