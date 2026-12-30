export const placeholder = '/images/brand/product-placeholder.svg';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export function displayPrice(price) {
    return currency.format(price);
}

export function selectPhoto(photos, name) {
    return photos.has(name) && name !== 'no-image.jpg' ? `/images/products/${name}` : placeholder;
}

export function summarizeCart({ items, total }) {
    const entries = Object.values(items);
    return {
        items: entries,
        quantity: entries.reduce((count, item) => count + Number(item.quantity), 0),
        // The backend applies discounts and rounding.
        total: Number(total).toFixed(2),
    };
}
