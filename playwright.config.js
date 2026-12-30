import { defineConfig } from '@playwright/test';

const servers = [
    { name: 'dev', script: 'dev', port: 5510 },
    { name: 'preview', script: 'preview', port: 4174 },
];
const origin = port => 'http://127.0.0.1:' + port;

export default defineConfig({
    testDir: './tests/e2e',
    forbidOnly: !!process.env.CI,
    workers: 2,
    use: { browserName: 'chromium', serviceWorkers: 'block' },
    projects: servers.map(({ name, port }) => ({ name, use: { baseURL: origin(port) } })),
    webServer: servers.map(({ script, port }) => ({
        command: 'npm run ' + script + ' -- --host 127.0.0.1 --port ' + port,
        url: origin(port),
        reuseExistingServer: false,
    })),
});
