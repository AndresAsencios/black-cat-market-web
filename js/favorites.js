import { userService } from './services/user-service.js';
import { notify } from './template-builder.js';

const memory = new Map();
const volatile = new Set();

function key() {
    return (
        'black-cat-market:favorites:' +
        (userService.isLoggedIn() ? 'account:' + userService.session.username : 'guest')
    );
}

export function favoriteIds() {
    const scope = key();
    if (volatile.has(scope)) return new Set(memory.get(scope));
    try {
        const stored = JSON.parse(localStorage.getItem(scope));
        if (Array.isArray(stored)) return new Set(stored.filter(id => Number.isSafeInteger(id) && id > 0));
    } catch {
        // The in-memory list remains usable if browser storage is blocked.
    }
    return new Set(memory.get(scope));
}

export function syncFavorites() {
    const ids = favoriteIds();
    for (const button of document.querySelectorAll('[data-action="favorite"]')) {
        button.setAttribute('aria-pressed', String(ids.has(Number(button.dataset.productId))));
    }
}

export function toggleFavorite(id) {
    if (!Number.isSafeInteger(id) || id < 1) return;
    const ids = favoriteIds();
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    const scope = key();
    memory.set(scope, ids);
    try {
        localStorage.setItem(scope, JSON.stringify([...ids]));
        volatile.delete(scope);
    } catch {
        volatile.add(scope);
        notify('Favorites are available for this visit only. Browser storage is unavailable.');
    }
    syncFavorites();
}
