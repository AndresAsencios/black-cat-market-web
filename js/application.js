import '@fontsource-variable/inter';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/playfair-display/wght-italic.css';
import 'bootswatch/dist/sandstone/bootstrap.css';
import { placeholder } from './storefront.js';
import '../css/main.css';
import '../css/premium.css';

import { templateBuilder } from './template-builder.js';
import { categoryService } from './services/categories-service.js';
import { productService } from './services/products-service.js';
import { profileService } from './services/profile-service.js';
import { cartService } from './services/shoppingcart-service.js';
import { userService } from './services/user-service.js';
import { ordersService } from './services/orders-service.js';
import { applyFilters } from './filter.js';
import { cancelLoading, startLoading } from './loading-state.js';
import { activateBrandMascot, resetMascotFeedback } from './mascot-feedback.js';
import { catalogProducts } from './product-catalog.js';
import { showImageDetailForm } from './product-images.js';
import { toggleFavorite, syncFavorites } from './favorites.js';
import { chooseSuggestion, closeSuggestions, moveSuggestion, suggestProducts } from './search-suggestions.js';
import { closeCartPreview, openCartPreview } from './cart-preview.js';

let viewRevision = 0;
let renderedHash;
const privatePages = new Map([
    ['cart', 'cart'],
    ['profile', 'profile'],
    ['checkout', 'checkout'],
    ['orders', 'orders'],
    ['confirmation', 'order confirmation'],
]);
const publicPages = new Set(['', 'home', 'market', 'about', 'favorites']);
let wakeTimer;

function readRoute() {
    const [path, query] = location.hash.slice(1).split('?');
    const [page, id, ...extra] = path.split('/');
    const known = publicPages.has(page) || privatePages.has(page);
    const validId = /^\d+$/.test(id ?? '') && Number(id) > 0 && Number(id) <= 2147483647;
    const validPath =
        id === undefined ? page !== 'confirmation' : ['orders', 'confirmation'].includes(page) && validId;
    return {
        page,
        id,
        term: new URLSearchParams(query).get('q') ?? '',
        valid: known && validPath && !extra.length,
    };
}

function renderRoute(force = false) {
    if (!force && renderedHash === location.hash) return;
    renderedHash = location.hash;
    resetMascotFeedback();
    closeSuggestions();
    closeCartPreview();
    resetSleepingMerlin();
    const { page, id, term, valid } = readRoute();
    if (!valid) {
        loadView(current => templateBuilder.build('not-found', {}, 'main', current), 'Loading this page…');
        return;
    }
    if (page === 'checkout' || page === 'confirmation') {
        document.querySelector('#errors .alert-success')?.remove();
    }
    if (privatePages.has(page) && !userService.isLoggedIn()) {
        const current = beginView();
        templateBuilder.build('sign-in-required', { page: privatePages.get(page) }, 'main', current);
    } else if (page === 'cart') {
        showCart();
    } else if (page === 'profile') {
        editProfile();
    } else if (page === 'checkout') {
        loadView(
            current =>
                ordersService.openCheckout(current, orderId => navigate('#confirmation/' + orderId, true)),
            'Loading checkout…',
        );
    } else if (page === 'orders' && id === undefined) {
        loadView(current => ordersService.showHistory(current), 'Loading your orders…');
        markNavigation('orderHistory');
    } else if (page === 'orders' || page === 'confirmation') {
        loadView(
            current => ordersService.showOrder(Number(id), page === 'confirmation', current),
            'Loading order details…',
        );
    } else if (page === 'about') {
        loadView(current => templateBuilder.build('about', {}, 'main', current), 'Loading our story…');
        markNavigation('about');
    } else if (page === 'favorites') {
        loadView(current => productService.showFavorites(current), 'Loading your favorites…');
        markNavigation('favorites');
    } else if (page === 'market') {
        shop(term);
    } else {
        loadHome();
    }
}

function navigate(hash, replace = false) {
    if (location.hash !== hash) {
        if (replace) history.replaceState(null, '', hash);
        else history.pushState(null, '', hash);
    }
    renderRoute(true);
}

function marketHash(term) {
    return term ? '#market?' + new URLSearchParams({ q: term }) : '#market';
}

window.addEventListener('popstate', () => renderRoute());
window.addEventListener('hashchange', () => renderRoute());

function markNavigation(action) {
    document
        .querySelectorAll('#navigation [data-action], .customer-account-links a, .site-footer nav a')
        .forEach(link => {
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
    cancelLoading(document.getElementById('main'));
    cancelLoading(document.getElementById('content'));
    templateBuilder.clear('main');
    closeAccount();
    hideModalForm();
    document.getElementById('main').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
    return () => revision === viewRevision;
}

async function loadView(render, message) {
    const current = beginView();
    const stopLoading = startLoading(document.getElementById('main'), current, message);
    try {
        return await render(current);
    } finally {
        stopLoading();
    }
}

function showLoginForm(data = {}) {
    hideModalForm();
    templateBuilder.openDialog('login-form', data);
}

function hideModalForm() {
    document.querySelector('#login dialog')?.close();
    templateBuilder.clear('login');
}

function login() {
    userService.login(document.getElementById('username').value, document.getElementById('password').value);
}

async function register(form) {
    const button = form.querySelector('[type="submit"]');
    if (button.disabled || userService.isLoggedIn()) return;
    const error = form.querySelector('[role="alert"]');
    const { username, password, confirmPassword } = form.elements;
    for (const field of [username, password, confirmPassword]) field.removeAttribute('aria-invalid');
    error.textContent = '';
    let invalid;
    if (!username.value.trim() || username.value.trim().length > 50) {
        invalid = [username, 'Enter a username of 1 to 50 characters.'];
    } else if (!password.value.trim()) {
        invalid = [password, 'Enter a password.'];
    } else if (new TextEncoder().encode(password.value).length > 72) {
        invalid = [password, 'Use a shorter password. The limit is 72 bytes.'];
    } else if (password.value !== confirmPassword.value) {
        invalid = [confirmPassword, 'Passwords must match.'];
    }
    if (invalid) {
        const [field, message] = invalid;
        field.setAttribute('aria-invalid', 'true');
        error.textContent = message;
        field.focus();
        return;
    }
    const newUsername = username.value.trim();
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    try {
        const response = await userService.register(newUsername, password.value, confirmPassword.value);
        if (response.status !== 201) throw new Error('Registration not confirmed');
        if (form.isConnected) showLoginForm({ username: newUsername, created: true });
    } catch (failure) {
        if (!form.isConnected) return;
        const status = failure.response?.status;
        error.textContent =
            status === 400 || status === 409
                ? 'Check your entries or try a different username.'
                : 'Could not create your account. Please try again.';
    } finally {
        button.disabled = false;
        form.removeAttribute('aria-busy');
    }
}

function setQuery(value) {
    productService.term = value;
    const field = document.querySelector('#search input');
    if (field) field.value = value;
}

function focusMarket() {
    const market = document.getElementById('market');
    market.focus({ preventScroll: true });
    market.scrollIntoView();
}

function loadHome(term = '', openMarket = false) {
    setQuery(term);
    return loadView(async current => {
        if (!(await templateBuilder.build('home', {}, 'main', current))) return;
        heroObserver.observe(document.querySelector('.hero'));
        if (openMarket) focusMarket();
        productService.search(true);
        categoryService.getAllCategories(current);
    }, 'Loading the market…');
}

function shop(term = productService.term) {
    if (!document.getElementById('market')) {
        return loadHome(term, true);
    }
    hideModalForm();
    if (term !== productService.term) {
        setQuery(term);
        productService.refresh();
    }
    focusMarket();
}

function resetFilters() {
    if (productService.term) navigate('#market', true);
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

function closeAccount() {
    const account = document.querySelector('.customer-account');
    if (account) account.open = false;
}

document.addEventListener('focusin', event => {
    if (!event.target.closest('#navigation, .menu-toggle')) closeMenu();
    if (!event.target.closest('.customer-account')) closeAccount();
    if (!event.target.closest('#search')) closeSuggestions();
    if (!event.target.closest('.cart-controls')) closeCartPreview();
});

document.addEventListener('keydown', event => {
    if (event.target.matches('#search input')) {
        moveSuggestion(event);
        if (event.defaultPrevented) return;
    }
    if (event.key === 'Escape' && document.querySelector('.cart-preview-toggle[aria-expanded="true"]')) {
        event.preventDefault();
        closeCartPreview(true);
        return;
    }
    const account = document.querySelector('.customer-account[open]');
    if (event.key === 'Escape' && account) {
        closeAccount();
        account.querySelector('summary').focus();
        return;
    }
    const menu = document.querySelector('.menu-toggle[aria-expanded="true"]');
    if (event.key === 'Escape' && menu) {
        closeMenu();
        menu.focus();
    }
});

function editProfile() {
    loadView(current => profileService.loadProfile(current), 'Loading your profile…');
    markNavigation('editProfile');
}

function saveProfile(form) {
    const profile = Object.fromEntries(new FormData(form));
    const revision = viewRevision;
    profileService.updateProfile(form, profile, () => revision === viewRevision);
}

function showCart() {
    loadView(current => cartService.loadCartPage(current), 'Loading your cart…');
    markNavigation('showCart');
}

async function confirmClearCart() {
    await templateBuilder.openDialog('clear-cart');
}

async function addProduct(button) {
    const detail = button.closest('dialog');
    const status = detail?.querySelector('.purchase-status');
    const quantityField = detail?.querySelector('[name="purchase-quantity"]');
    if (quantityField && !quantityField.reportValidity()) return;
    const quantity = quantityField?.valueAsNumber ?? 1;
    const stock =
        button.dataset.stock === undefined || button.dataset.stock === ''
            ? undefined
            : Number(button.dataset.stock);
    const label = button.textContent;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'Adding…';
    if (status) status.textContent = '';
    const photo = (
        detail?.querySelector('#product-image') ?? button.closest('.product')?.querySelector('img')
    )?.src;
    if (quantityField) quantityField.disabled = true;
    const added = await cartService.addToCart(Number(button.dataset.productId), {
        dialog: detail,
        photo,
        quantity,
        stock,
    });
    if (quantityField) quantityField.disabled = false;
    button.textContent = label;
    button.removeAttribute('aria-busy');
    button.disabled = false;
    if (status)
        status.textContent = added ? 'Added to your cart.' : 'Could not add this product. Check your cart.';
}

document.addEventListener(
    'error',
    event => {
        const image = event.target;
        if (image.id === 'developer-portrait') {
            image.hidden = true;
            image.nextElementSibling.hidden = false;
            return;
        }
        if (
            !image.matches?.(
                '.photo img, #product-image, #search-suggestions img, .pick img, .preview-item img',
            )
        )
            return;
        const fallback = new URL(placeholder, document.baseURI).href;
        if (image.src === fallback) image.removeAttribute('src');
        else image.src = fallback;
    },
    true,
);

function openProduct(product) {
    if (!product) return;
    hideModalForm();
    showImageDetailForm(product, product.imageUrl);
}

function resetSleepingMerlin() {
    clearTimeout(wakeTimer);
    document.querySelector('.sleeping-merlin').classList.remove('awake');
    document.querySelector('.merlin-reaction').textContent = '';
}

function wakeMerlin(button) {
    resetSleepingMerlin();
    button.classList.add('awake');
    document.querySelector('.merlin-reaction').textContent = 'I was just resting my whiskers.';
    wakeTimer = setTimeout(resetSleepingMerlin, 3200);
}

const sleepingMerlin = document.querySelector('.sleeping-merlin');
const sleeperObserver = new IntersectionObserver(([entry]) => {
    sleepingMerlin.classList.toggle('in-view', entry.isIntersecting);
});
sleeperObserver.observe(sleepingMerlin);

const backToTop = document.querySelector('.back-to-top');
const pageScroller = document.scrollingElement;

function updateBackToTop() {
    backToTop.hidden = pageScroller.scrollTop < 240;
}

function scrollToPageTop() {
    document.querySelector('.brand')?.focus({ preventScroll: true });
    pageScroller.scrollTo({
        top: 0,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
}

window.addEventListener('scroll', updateBackToTop, { passive: true });
window.addEventListener('pageshow', updateBackToTop);
updateBackToTop();

const actions = new Map(
    Object.entries({
        loadHome: control => {
            navigate('#home');
            if (control.matches('.brand')) activateBrandMascot();
        },
        about: () => navigate('#about'),
        favorites: () => navigate('#favorites'),
        favorite: button => {
            toggleFavorite(Number(button.dataset.productId));
            if (readRoute().page === 'favorites' && button.closest('#favorites-products')) {
                const revision = viewRevision;
                productService
                    .showFavorites(() => revision === viewRevision, false)
                    .then(() => {
                        if (revision === viewRevision)
                            document.getElementById('favorites-title')?.focus({ preventScroll: true });
                    });
            }
        },
        openProduct: button =>
            openProduct(
                catalogProducts().find(product => product.productId === Number(button.dataset.productId)),
            ),
        searchSuggestion: option => openProduct(chooseSuggestion(Number(option.dataset.index))),
        cartPreview: toggle => openCartPreview(toggle, cartService.cart),
        wakeMerlin,
        toggleMascot: button => {
            const quote = document.getElementById(button.getAttribute('aria-controls'));
            const expanded = quote.hidden;
            button.setAttribute('aria-expanded', String(expanded));
            quote.hidden = !expanded;
        },
        editProfile: () => navigate('#profile'),
        showCart: () => navigate('#cart'),
        showLoginForm: () => showLoginForm(),
        showRegisterForm: () => {
            hideModalForm();
            templateBuilder.openDialog('register-form');
        },
        checkout: () => navigate('#checkout'),
        orderHistory: () => navigate('#orders'),
        viewOrder: button => navigate('#orders/' + button.dataset.orderId),
        hideModalForm,
        shop: () => navigate(marketHash(productService.term)),
        skip: () => document.getElementById('main').focus(),
        top: scrollToPageTop,
        filters: () => togglePanel(document.getElementById('filters')),
        menu: () => togglePanel(document.querySelector('.menu-toggle')),
        resetFilters,
        clearSearch: () => navigate('#market'),
        logout: () => userService.logout(),
        requestClearCart: confirmClearCart,
        clearCart: () => {
            hideModalForm();
            cartService.clearCart();
        },
        retryCart: () => renderRoute(true),
        retryPage: () => renderRoute(true),
        addProduct,
        removeItem: async button => {
            button.setAttribute('aria-disabled', 'true');
            button.setAttribute('aria-busy', 'true');
            await cartService.removeItem(Number(button.dataset.productId));
            button.removeAttribute('aria-disabled');
            button.removeAttribute('aria-busy');
        },
        changeQuantity: button =>
            cartService.changeQuantity(Number(button.dataset.productId), Number(button.dataset.step)),
    }),
);

document.addEventListener('click', event => {
    const control = event.target.closest('[data-action]');
    if (!event.target.closest('#search')) closeSuggestions();
    if (!event.target.closest('.cart-controls')) closeCartPreview();
    if (!event.target.closest('.customer-account')) closeAccount();
    if (control?.dataset.action !== 'menu' && !event.target.closest('#search')) closeMenu();
    const category = event.target.closest('[data-category]');
    if (category) {
        const select = document.getElementById('category-select');
        select.value = category.dataset.category;
        select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (!control) return;
    event.preventDefault();
    if (!control.disabled && control.getAttribute('aria-disabled') !== 'true') {
        actions.get(control.dataset.action)?.(control);
    }
});
document.addEventListener('mousedown', event => {
    if (event.target.closest('#search-suggestions [role="option"]')) event.preventDefault();
});
document.addEventListener('submit', event => {
    event.preventDefault();
    if (event.target.id === 'credentials') login();
    if (event.target.id === 'registration') register(event.target);
    if (event.target.id === 'profile-form') saveProfile(event.target);
    if (event.target.id === 'search') {
        const product = chooseSuggestion();
        if (product) {
            openProduct(product);
            return;
        }
        closeMenu();
        navigate(marketHash(event.target.querySelector('input').value.trim()));
    }
});
document.addEventListener('input', event => {
    if (event.target.matches('#search input')) {
        if (!event.target.value && productService.term) navigate('#market', true);
        else suggestProducts(event.target);
    }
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
        const { page, valid } = readRoute();
        if (hero) markNavigation(hero.getBoundingClientRect().bottom > 85 ? 'loadHome' : 'shop');
        else if (valid && page === 'about') markNavigation('about');
        else if (valid && page === 'favorites') markNavigation('favorites');
        else if (valid && loggedin && page === 'profile') markNavigation('editProfile');
        else if (valid && loggedin && page === 'orders') markNavigation('orderHistory');
    }
}

userService.addEventListener('login', () => {
    hideModalForm();
    const { page } = readRoute();
    if (privatePages.has(page) || page === 'favorites') renderRoute(true);
    else {
        productService.enableButtons();
        syncFavorites();
    }
    renderHeader();
    if (page !== 'cart' && page !== 'checkout') cartService.loadCart();
});
userService.addEventListener('logout', () => {
    cartService.reset();
    ordersService.confirmation = null;
    ordersService.celebration = null;
    resetMascotFeedback(true);
    templateBuilder.clear('header-user');
    navigate('#home', true);
    renderHeader();
});

userService.loadUser();
document.getElementById('copyright-year').textContent = String(new Date().getFullYear());
renderRoute();
renderHeader();
if (userService.isLoggedIn() && !['cart', 'checkout'].includes(readRoute().page)) cartService.loadCart();
