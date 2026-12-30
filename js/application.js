import '@fontsource-variable/inter';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/playfair-display/wght-italic.css';
import 'bootswatch/dist/sandstone/bootstrap.css';
import { placeholder } from './storefront.js';
import '../css/main.css';

import { templateBuilder } from './template-builder.js';
import { categoryService } from './services/categories-service.js';
import { productService } from './services/products-service.js';
import { profileService } from './services/profile-service.js';
import { cartService } from './services/shoppingcart-service.js';
import { userService } from './services/user-service.js';
import { applyFilters } from './filter.js';

let viewRevision = 0;

function markNavigation(action) {
    document.querySelectorAll('#navigation [data-action]').forEach(link => {
        if (link.dataset.action === action) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
    });
}

const heroObserver = new IntersectionObserver(
    ([entry]) => {
        if (entry.target.isConnected) markNavigation(entry.isIntersecting ? 'loadHome' : 'shop');
    },
    { rootMargin: '-85px 0px 0px' },
);

function beginView() {
    heroObserver.disconnect();
    markNavigation(null);
    const revision = ++viewRevision;
    templateBuilder.clear('main');
    hideModalForm();
    document.getElementById('main').focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return () => revision === viewRevision;
}

function showLoginForm() {
    templateBuilder.openDialog('login-form');
}

function hideModalForm() {
    document.querySelector('#login dialog')?.close();
    templateBuilder.clear('login');
}

function login() {
    userService.login(document.getElementById('username').value, document.getElementById('password').value);
}

function setQuery(value) {
    productService.term = value;
    const field = document.querySelector('#search input');
    if (field) field.value = value;
}

async function loadHome(term = '') {
    setQuery(term);
    const current = beginView();
    if (await templateBuilder.build('home', {}, 'main', current)) {
        heroObserver.observe(document.querySelector('.hero'));
        const ready = productService.search(true);
        categoryService.getAllCategories(current);
        await ready;
        return current();
    }
}

async function shop(term = productService.term) {
    if (!document.getElementById('market')) {
        if (!(await loadHome(term))) return;
    } else if (term !== productService.term) {
        setQuery(term);
        productService.refresh();
    }
    const market = document.getElementById('market');
    market.focus({ preventScroll: true });
    market.scrollIntoView();
}

function resetFilters() {
    setQuery('');
    document.getElementById('category-select').value = '0';
    document.getElementById('subcategory-select').value = '';
    const min = document.getElementById('min-price');
    const max = document.getElementById('max-price');
    min.value = min.min;
    max.value = max.max;
    applyFilters(min);
    productService.search();
    document.getElementById('filters').focus({ preventScroll: true });
}

function togglePanel(button, force) {
    const expanded = force ?? button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanded));
    if (button.id === 'filters') document.getElementById('filter-panel').hidden = !expanded;
}

function closeMenu() {
    const menu = document.querySelector('.menu-toggle');
    if (menu) togglePanel(menu, false);
}

document.addEventListener('focusin', event => {
    if (!event.target.closest('#navigation, .menu-toggle')) closeMenu();
});

document.addEventListener('keydown', event => {
    const menu = document.querySelector('.menu-toggle[aria-expanded="true"]');
    if (event.key === 'Escape' && menu) {
        closeMenu();
        menu.focus();
    }
});

function editProfile() {
    profileService.loadProfile(beginView());
    markNavigation('editProfile');
}

function saveProfile() {
    const firstName = document.getElementById('firstName').value;
    const lastName = document.getElementById('lastName').value;
    const phone = document.getElementById('phone').value;
    const email = document.getElementById('email').value;
    const address = document.getElementById('address').value;
    const city = document.getElementById('city').value;
    const state = document.getElementById('state').value;
    const zip = document.getElementById('zip').value;

    const profile = {
        firstName,
        lastName,
        phone,
        email,
        address,
        city,
        state,
        zip,
    };

    const revision = viewRevision;
    profileService.updateProfile(profile, () => revision === viewRevision);
}

function showCart() {
    cartService.loadCartPage(beginView());
}

document.addEventListener(
    'error',
    event => {
        const image = event.target;
        if (!image.matches?.('.photo img, #product-image')) return;
        const fallback = new URL(placeholder, document.baseURI).href;
        if (image.src === fallback) image.removeAttribute('src');
        else image.src = fallback;
    },
    true,
);

const actions = new Map(
    Object.entries({
        loadHome,
        editProfile,
        showCart,
        showLoginForm,
        hideModalForm,
        shop,
        top: () => {
            window.scrollTo(0, 0);
            document.querySelector('.brand')?.focus();
        },
        filters: () => togglePanel(document.getElementById('filters')),
        menu: () => togglePanel(document.querySelector('.menu-toggle')),
        resetFilters,
        clearSearch: () => shop(''),
        logout: () => userService.logout(),
        clearCart: () => cartService.clearCart(),
    }),
);

document.addEventListener('click', event => {
    const control = event.target.closest('[data-action]');
    if (control?.dataset.action !== 'menu' && !event.target.closest('#search')) closeMenu();
    const category = event.target.closest('[data-category]');
    if (category) {
        const select = document.getElementById('category-select');
        select.value = category.dataset.category;
        select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (!control) return;
    event.preventDefault();
    actions.get(control.dataset.action)?.();
});
document.addEventListener('submit', event => {
    event.preventDefault();
    if (event.target.id === 'credentials') login();
    if (event.target.matches('.profile')) saveProfile();
    if (event.target.id === 'search') {
        closeMenu();
        shop(event.target.querySelector('input').value.trim());
    }
});
document.addEventListener('input', event => {
    if (event.target.matches('#search input') && !event.target.value && productService.term) shop('');
    if (event.target.matches('#filter-panel input')) applyFilters(event.target);
});

document.addEventListener('change', event => {
    if (event.target.id === 'sort') {
        productService.refresh();
        return;
    }
    if (event.target.matches('.filter-box input, .filter-box select')) {
        applyFilters(event.target);
        productService.search();
    }
});

async function renderHeader() {
    const loggedin = userService.isLoggedIn();
    const user = {
        search: productService.term,
        username: userService.session?.username,
        loggedin,
        loggedout: !loggedin,
    };
    if (await templateBuilder.build('header', user, 'header-user')) {
        cartService.updateCartDisplay();
        const hero = document.querySelector('.hero');
        if (hero) markNavigation(hero.getBoundingClientRect().bottom > 85 ? 'loadHome' : 'shop');
    }
}

userService.addEventListener('login', () => {
    hideModalForm();
    renderHeader();
    productService.enableButtons();
    cartService.loadCart();
});
userService.addEventListener('logout', () => {
    cartService.reset();
    templateBuilder.clear('header-user');
    setQuery('');
    renderHeader();
    loadHome();
});

userService.loadUser();
renderHeader();
if (userService.isLoggedIn()) cartService.loadCart();
loadHome();
