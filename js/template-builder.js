class TemplateBuilder {
    revisions = {};

    // Mustache 0.1 shares context and parses section output again as template code.
    // Expand our single-level sections first and render each text fragment once.
    render(template, data) {
        const renderer = Object.create(Mustache);
        renderer.escape = value => String(value ?? '')
            .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
        renderer.find = key => renderer.context[key.trim()] ?? '';
        const renderText = (text, context) => {
            renderer.context = context;
            return renderer.render_tags(text);
        };
        let html = '';
        let offset = 0;
        const sections = /{{([#^])(\w+)}}([\s\S]*?){{\/\2}}/g;
        for (const match of template.matchAll(sections)) {
            html += renderText(template.slice(offset, match.index), data);
            const [, type, key, body] = match;
            const value = data[key];
            const rows = Array.isArray(value) ? value : value ? [data] : [];
            if (type === '#') {
                for (const row of rows) html += renderText(body, row);
            } else if (!rows.length) {
                html += renderText(body, data);
            }
            offset = match.index + match[0].length;
        }
        return html + renderText(template.slice(offset), data);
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
            const {data: template} = await axios.get(`templates/${name}.html`, {timeout: 10000});
            if (!valid()) return false;
            element.innerHTML = this.render(template, data);
            return true;
        } catch {
            if (valid()) notify('Could not load this section. Please try again.');
            return false;
        }
    }
}

const templateBuilder = new TemplateBuilder();

function notify(message, success = false) {
    const alert = document.createElement('div');
    alert.className = 'alert ' + (success ? 'alert-success' : 'alert-warning');
    alert.setAttribute('role', 'alert');
    alert.textContent = message;
    document.getElementById('errors').appendChild(alert);
    setTimeout(() => alert.remove(), 5000);
}
