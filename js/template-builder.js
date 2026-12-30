import axios from 'axios';
import Mustache from 'mustache';

class TemplateBuilder {
    revisions = {};

    async openDialog(name, data = {}) {
        if (!(await this.build(name, data, 'login'))) return;
        const dialog = document.querySelector('#login dialog');
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        dialog.showModal();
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

export function notify(message, success = false) {
    const alert = document.createElement('div');
    alert.className = 'alert ' + (success ? 'alert-success' : 'alert-warning');
    alert.setAttribute('role', 'alert');
    alert.textContent = message;
    document.getElementById('errors').appendChild(alert);
    setTimeout(() => alert.remove(), 5000);
}
