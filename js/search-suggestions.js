import { fetchProducts } from './product-catalog.js';

let revision = 0;
let matches = [];
let selected = -1;

export function closeSuggestions() {
    revision++;
    matches = [];
    selected = -1;
    const input = document.querySelector('#search input');
    const list = document.getElementById('search-suggestions');
    if (list) list.hidden = true;
    if (input) {
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
    }
}

export async function suggestProducts(input) {
    closeSuggestions();
    const current = revision;
    const term = input.value.trim().toLowerCase();
    if (!term) return;
    const products = await fetchProducts().catch(() => []);
    if (current !== revision || !input.isConnected || document.activeElement !== input) return;
    matches = products.filter(product => product.name.toLowerCase().includes(term)).slice(0, 6);
    if (!matches.length) return;

    const list = document.getElementById('search-suggestions');
    list.replaceChildren(
        ...matches.map((product, index) => {
            const option = document.createElement('li');
            option.id = 'search-option-' + index;
            option.dataset.action = 'searchSuggestion';
            option.dataset.index = index;
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');
            const image = new Image();
            image.alt = '';
            image.src = product.imageUrl;
            const name = document.createElement('span');
            name.textContent = product.name;
            const price = document.createElement('strong');
            price.textContent = product.displayPrice;
            option.append(image, name, price);
            return option;
        }),
    );
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
}

export function chooseSuggestion(index = selected) {
    const product = matches[index];
    if (product) closeSuggestions();
    return product;
}

export function moveSuggestion(event) {
    if (!matches.length) return;
    if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeSuggestions();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const offset = event.key === 'ArrowDown' ? 1 : -1;
        selected =
            selected < 0 && offset < 0
                ? matches.length - 1
                : (selected + offset + matches.length) % matches.length;
        const options = document.querySelectorAll('#search-suggestions [role="option"]');
        options.forEach((option, index) => option.setAttribute('aria-selected', String(index === selected)));
        event.target.setAttribute('aria-activedescendant', options[selected].id);
    }
}
