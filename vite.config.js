import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    server: { port: 5500, strictPort: true },
    preview: { port: 4173, strictPort: true },
    build: { outDir: 'dist' },
    test: { include: ['tests/unit/**/*.test.js'] },
    plugins: [
        {
            name: 'storefront-licenses',
            apply: 'build',
            generateBundle() {
                const licenses = [
                    'axios/LICENSE',
                    'mustache/LICENSE',
                    'bootswatch/LICENSE',
                    '@fontsource-variable/inter/LICENSE',
                    '@fontsource-variable/playfair-display/LICENSE',
                    '@fortawesome/fontawesome-free/LICENSE.txt',
                ];
                const notices = licenses.map(
                    file => file + '\n' + readFileSync('node_modules/' + file, 'utf8'),
                );
                notices.unshift(
                    'Bootstrap CSS (MIT), Copyright 2011-2025 The Bootstrap Authors. See MIT terms under bootswatch/LICENSE.',
                );
                this.emitFile({
                    type: 'asset',
                    fileName: 'third-party-licenses.txt',
                    source: notices.join('\n\n'),
                });
            },
        },
        {
            name: 'local-sandstone-fonts',
            enforce: 'pre',
            transform(css, id) {
                if (!id.endsWith('/bootswatch/dist/sandstone/bootstrap.css')) return;
                // Keep the theme's Google Fonts import out of the local font bundle.
                return css.replace(/@import url\("https:\/\/fonts\.googleapis\.com\/[^"]+"\);/, '');
            },
        },
    ],
});
