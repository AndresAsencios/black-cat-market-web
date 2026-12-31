import axios from 'axios';
import Mustache from 'mustache';

class TemplateBuilder {
    revisions = {};

    async openDialog(name, data = {}) {
        if (!(await this.build(name, data, 'login'))) return;
        const dialog = document.querySelector('#login dialog');
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        dialog.showModal();
        return dialog;
    }

    clear(target) {
        this.revisions[target] = (this.revisions[target] || 0) + 1;
        document.getElementById(target).replaceChildren();
    }

    async build(name, data, target, current = () => true) {
        const element = document.getElementById(target);
        const revision = (this.revisions[target] || 0) + 1;
        this.revisions[target] = revision;
        const valid = () => element?.isConnected && this.revisions[target] === revision && current();
        try {
            const { data: template } = await axios.get(`templates/${name}.html`, { timeout: 10000 });
            if (!valid()) return false;
            element.innerHTML = Mustache.render(template, data);
            return true;
        } catch {
            if (valid()) notify('Could not load this section. Please try again.');
            return false;
        }
    }
}

export const templateBuilder = new TemplateBuilder();

export function notify(message, success = false, role = 'alert') {
    const notices = document.getElementById('errors');
    const errors = notices.querySelectorAll('.alert-warning [role="alert"]');
    if (!success && [...errors].some(error => error.textContent === message)) return;

    const notice = document.createElement('div');
    notice.className = 'alert ' + (success ? 'alert-success' : 'alert-warning');
    const text = document.createElement('span');
    text.setAttribute('role', role);
    text.textContent = message;
    notice.append(text);

    if (success) {
        notices.querySelector('.alert-success')?.remove();
        setTimeout(() => notice.remove(), 3000);
    } else {
        const previousFocus = document.activeElement;
        const dismiss = document.createElement('button');
        dismiss.type = 'button';
        dismiss.className = 'close-button notice-dismiss';
        dismiss.setAttribute('aria-label', 'Dismiss notification');
        dismiss.textContent = '×';
        dismiss.addEventListener('click', () => {
            notice.remove();
            previousFocus?.focus({ preventScroll: true });
        });
        notice.append(dismiss);
    }
    notices.append(notice);
}
