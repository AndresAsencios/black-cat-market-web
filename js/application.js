import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import 'bootswatch/dist/sandstone/bootstrap.css';
import '@fortawesome/fontawesome-free/css/fontawesome.css';
import '@fortawesome/fontawesome-free/css/solid.css';
import '../css/main.css';

import { templateBuilder } from './template-builder.js';
import { categoryService } from './services/categories-service.js';
import { productService } from './services/products-service.js';
import { profileService } from './services/profile-service.js';
import { cartService } from './services/shoppingcart-service.js';
import { userService } from './services/user-service.js';
import { applyFilters } from './filter.js';

let viewRevision = 0;

function beginView() {
    const revision = ++viewRevision;
    templateBuilder.clear('main');
    hideModalForm();
    return () => revision === viewRevision;
}

function showLoginForm() {
    templateBuilder.build('login-form', {}, 'login');
}

function hideModalForm() {
    templateBuilder.clear('login');
}

function login() {
    userService.login(document.getElementById('username').value, document.getElementById('password').value);
}

async function loadHome() {
    const current = beginView();
    if (await templateBuilder.build('home', {}, 'main', current)) {
        productService.search(true);
        categoryService.getAllCategories(current);
    }
}

function editProfile() {
    profileService.loadProfile(beginView());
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
        const fallback = new URL('./images/products/no-image.jpg', document.baseURI).href;
        if (image.src === fallback) image.removeAttribute('src');
        else image.src = fallback;
    },
    true,
);

const actions = new Map(
    Object.entries({
        loadHome,
        editProfile,
        saveProfile,
        showCart,
        showLoginForm,
        hideModalForm,
        login,
        logout: () => userService.logout(),
        clearCart: () => cartService.clearCart(),
    }),
);

document.addEventListener('click', event => {
    const control = event.target.closest('[data-action]');
    if (!control) return;
    event.preventDefault();
    actions.get(control.dataset.action)?.();
});
document.addEventListener('change', event => {
    if (event.target.matches('.filter-box input, .filter-box select')) {
        applyFilters(event.target);
        productService.search();
    }
});

async function renderHeader() {
    const loggedin = userService.isLoggedIn();
    const user = { username: userService.session?.username, loggedin, loggedout: !loggedin };
    if (await templateBuilder.build('header', user, 'header-user')) cartService.updateCartDisplay();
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
    renderHeader();
    loadHome();
});

userService.loadUser();
renderHeader();
if (userService.isLoggedIn()) cartService.loadCart();
loadHome();
