class UserService {
    session = null;
    expiryTimer;

    // Only the server verifies the signature. Reject unreadable or expired sessions locally.
    readSession(user) {
        if (typeof user?.username !== 'string' || !user.username.trim() ||
            typeof user.token !== 'string' || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(user.token)) return null;
        const payload = user.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const {exp} = JSON.parse(atob(payload));
        if (!Number.isSafeInteger(exp) || exp * 1000 <= Date.now()) return null;
        return {username: user.username, token: user.token, expires: exp * 1000};
    }

    loadUser() {
        try {
            const stored = localStorage.getItem('user');
            if (!stored) return;
            this.session = this.readSession(JSON.parse(stored));
            if (this.session) return this.scheduleExpiry();
        } catch {
            // Storage may be blocked, or the saved session may be malformed.
        }
        this.removeStoredUser();
        notify('Please sign in again.');
    }

    removeStoredUser() {
        try {
            localStorage.removeItem('user');
        } catch {
            notify('Browser storage is unavailable. Check your site data settings.');
        }
    }

    scheduleExpiry() {
        clearTimeout(this.expiryTimer);
        const remaining = this.session.expires - Date.now();
        this.expiryTimer = setTimeout(() => {
            if (this.session?.expires <= Date.now()) this.logout(true);
            else if (this.session) this.scheduleExpiry();
        }, Math.min(remaining, 2147483647));
    }

    isLoggedIn() {
        return !!this.session && this.session.expires > Date.now();
    }

    async protectedRequest(method, url, data) {
        const session = this.session;
        if (!session || !this.isLoggedIn()) {
            if (session) this.logout(true);
            return;
        }
        if (new URL(url, config.baseUrl).origin !== config.baseUrl) throw new Error('Invalid API origin');
        try {
            const response = await api.request({
                method, url, data, headers: {Authorization: `Bearer ${session.token}`}
            });
            if (session === this.session) return response;
        } catch (error) {
            if (session !== this.session) return;
            if (error.response?.status === 401) this.logout(true);
            else if (error.response?.status === 403) notify('You do not have permission for this action.');
            else throw error;
        }
    }

    async setHeaderLogin() {
        const loggedin = this.isLoggedIn();
        const user = {username: this.session?.username, loggedin, loggedout: !loggedin};
        if (await templateBuilder.build('header', user, 'header-user')) cartService.updateCartDisplay();
    }

    async register(username, password, confirmPassword) {
        try {
            await api.post('/register', {username, password, confirmPassword, role: 'USER'});
        } catch {
            notify('User registration failed.');
        }
    }

    async login(username, password) {
        const button = document.querySelector('#login-form .btn-primary');
        if (!button || button.disabled || this.session) return;
        button.disabled = true;
        const message = document.getElementById('login-error');
        message.textContent = '';
        try {
            const {data} = await api.post('/login', {username, password});
            if (!button.isConnected) return;
            const session = this.readSession({token: data.token, username: data.user.username});
            if (!session) throw new Error('Invalid session');
            this.session = session;
            this.scheduleExpiry();
            try {
                localStorage.setItem('user', JSON.stringify(session));
            } catch {
                notify('Signed in for this page only. Browser storage is unavailable.');
            }
            hideModalForm();
            this.setHeaderLogin();
            productService.enableButtons();
            cartService.loadCart();
        } catch (error) {
            message.textContent = error.response?.status === 401
                ? 'Incorrect username or password.' : 'Could not sign in. Please try again.';
        } finally {
            button.disabled = false;
        }
    }

    logout(expired = false) {
        clearTimeout(this.expiryTimer);
        this.session = null;
        this.removeStoredUser();
        cartService.reset();
        templateBuilder.clear('header-user');
        this.setHeaderLogin();
        loadHome();
        if (expired) notify('Your session ended. Please sign in again.');
    }
}

const userService = new UserService();
document.addEventListener('DOMContentLoaded', () => {
    userService.loadUser();
    userService.setHeaderLogin();
    if (userService.isLoggedIn()) cartService.loadCart();
});
