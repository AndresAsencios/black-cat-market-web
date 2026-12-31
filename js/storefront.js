export const placeholder = '/images/brand/product-placeholder.svg';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export function displayPrice(price) {
    return currency.format(price);
}

export function selectPhoto(photos, name) {
    return photos.has(name) && name !== 'no-image.jpg' ? `/images/products/${name}` : placeholder;
}

export function productView(product, imageUrl) {
    const stock = product.stock == null ? NaN : Number(product.stock);
    const unavailable = stock === 0;
    return {
        ...product,
        imageUrl,
        displayPrice: displayPrice(product.price),
        unavailable,
        stockLabel: unavailable ? 'Out of stock' : stock > 0 ? stock + ' in stock' : '',
    };
}

export function cartSubtotal(items) {
    return (
        items.reduce((sum, { product, quantity }) => sum + Math.round(product.price * 100) * quantity, 0) /
        100
    );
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
