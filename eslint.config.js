import js from '@eslint/js';
import globals from 'globals';

export default [
    {
        ignores: [
            'dist/**',
            'coverage/**',
            'playwright-report/**',
            'blob-report/**',
            'test-results/**',
            '**/lib/**',
            'public/**',
            '.env*',
        ],
    },
    js.configs.recommended,
    { files: ['js/**/*.js', 'tests/e2e/**/*.js'], languageOptions: { globals: globals.browser } },
    { files: ['*.config.js', 'tests/**/*.js'], languageOptions: { globals: globals.node } },
];
