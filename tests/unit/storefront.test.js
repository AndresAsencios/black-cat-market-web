import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildQuery, priceCeiling, validatePrices } from '../../js/filter.js';
import { selectPhoto, summarizeCart } from '../../js/storefront.js';

const defaults = { category: '0', type: '', min: '0', max: '400', ceiling: '400' };

test('default slider endpoints and Show All omit the filters', () => {
    expect(buildQuery(defaults)).toBe('');
});

test('preserves the API keys, escapes subcategories and combines prices', () => {
    expect(buildQuery({ ...defaults, category: '4', type: 'Grain & Rice', min: '5', max: '200' })).toBe(
        'cat=4&subCategory=Grain+%26+Rice&minPrice=5&maxPrice=200',
    );
});

test('zero is a valid maximum when the catalog has paid products', () => {
    expect(buildQuery({ ...defaults, max: '0' })).toBe('maxPrice=0');
});

test.each([
    ['2', '10', 'min-price', ['2', '10']],
    ['12', '9', 'min-price', ['12', '12']],
    ['12', '9', 'max-price', ['9', '9']],
    ['5', '5', 'max-price', ['5', '5']],
])('validates %s to %s when changing %s', (min, max, changed, expected) => {
    expect(validatePrices(min, max, changed)).toEqual(expected);
});

test('whole dollar steps include the highest fractional price', () => {
    expect(priceCeiling([{ price: 399.99 }, { price: 2 }])).toBe(400);
    expect(priceCeiling([{ price: '520.01' }])).toBe(521);
    expect(priceCeiling([])).toBe(0);
});

test('uses only known product photos', () => {
    const photos = new Set(['juice.jpg']);
    expect(selectPhoto(photos, 'juice.jpg')).toBe('/images/products/juice.jpg');
    for (const name of ['smartphone.jpg', '../juice.jpg', null, undefined]) {
        expect(selectPhoto(photos, name)).toBe('/images/brand/product-placeholder.svg');
    }
});

test('manifest includes juice and a nonempty fallback, and every asset exists', () => {
    const path = 'public/images/products/';
    const manifest = JSON.parse(readFileSync(path + 'photos.json', 'utf8'));
    expect(manifest).toEqual(expect.arrayContaining(['juice.jpg', 'no-image.jpg']));
    for (const photo of manifest) expect(readFileSync(path + photo).length, photo).toBeGreaterThan(0);
});

test('counts units across lines and keeps the API discounted total', () => {
    const items = { 1: { quantity: 2 }, 4: { quantity: 3 } };
    expect(summarizeCart({ items, total: '7.5' })).toEqual({
        items: Object.values(items),
        quantity: 5,
        total: '7.50',
    });
});

test('empty cart shows zero units and cents', () => {
    expect(summarizeCart({ items: {}, total: 0 })).toEqual({ items: [], quantity: 0, total: '0.00' });
});
