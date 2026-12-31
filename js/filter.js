export function priceCeiling(products) {
    // Include fractional prices while retaining whole-dollar slider steps.
    return products.reduce((limit, product) => Math.max(limit, Math.ceil(product.price)), 0);
}

export function initializePriceRange(products) {
    const min = document.getElementById('min-price');
    const max = document.getElementById('max-price');
    const type = document.getElementById('subcategory-select');
    const types = new Set(products.map(product => product.subCategory).filter(Boolean));
    [...types].sort().forEach(name => type.add(new Option(name, name)));
    min.max = max.max = String(priceCeiling(products));
    max.value = max.max;
    document.getElementById('max-price-display').textContent = max.value;
    document.querySelectorAll('.filter-box [inert]').forEach(element => {
        element.inert = false;
    });
}

export function validatePrices(min, max, changed) {
    if (Number(min) <= Number(max)) return [min, max];
    return changed === 'min-price' ? [min, min] : [max, max];
}

export function applyFilters(changed) {
    const min = document.getElementById('min-price');
    const max = document.getElementById('max-price');
    [min.value, max.value] = validatePrices(min.value, max.value, changed.id);
    const category = document.getElementById('category-select').value;
    document.querySelectorAll('[data-category]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.category === category));
    });
    const active = [];
    if (category !== '0') active.push(document.getElementById('category-select').selectedOptions[0].text);
    const type = document.getElementById('subcategory-select').value;
    if (type) active.push(type);
    if (min.value !== min.min || max.value !== max.max) active.push(`$${min.value}–$${max.value}`);
    document.getElementById('filters').classList.toggle('active', active.length > 0);
    document.getElementById('active-filters').hidden = !active.length;
    document.getElementById('filter-description').textContent = active.length
        ? 'Active filters: ' + active.join(' · ')
        : '';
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
