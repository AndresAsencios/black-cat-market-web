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

function showImageDetailForm(name, imageUrl) {
    templateBuilder.build('image-detail', {name, imageUrl}, 'login');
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

function saveProfile()
{
    const firstName = document.getElementById("firstName").value;
    const lastName = document.getElementById("lastName").value;
    const phone = document.getElementById("phone").value;
    const email = document.getElementById("email").value;
    const address = document.getElementById("address").value;
    const city = document.getElementById("city").value;
    const state = document.getElementById("state").value;
    const zip = document.getElementById("zip").value;

    const profile = {
        firstName,
        lastName,
        phone,
        email,
        address,
        city,
        state,
        zip
    };

    const revision = viewRevision;
    profileService.updateProfile(profile, () => revision === viewRevision);
}

function showCart()
{
    cartService.loadCartPage(beginView());
}


document.addEventListener('error', event => {
    const image = event.target;
    if (!image.matches?.('.photo img, #product-image')) return;
    const fallback = new URL('./images/products/no-image.jpg', document.baseURI).href;
    if (image.src === fallback) image.removeAttribute('src');
    else image.src = fallback;
}, true);

document.addEventListener('DOMContentLoaded', loadHome);
