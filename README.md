# Black Cat Market

A vanilla JavaScript grocery storefront for Year Up United Capstone 3. Customers can browse and filter products, sign in, manage a persistent cart and update their profile. Based on the instructor-provided grocery storefront starter and its assets.

[Spring Boot backend and database setup](https://github.com/AndresAsencios/black-cat-market-api)

## Quick start

Install Git and [Node.js 24 LTS](https://nodejs.org/) with npm. The scripts also work with Node 26. Use a modern browser. No global npm tools are needed.

```sh
git clone https://github.com/AndresAsencios/black-cat-market-web.git
cd black-cat-market-web
npm ci
npm run dev
```

Stop VS Code Live Server first if it owns port 5500. Open [the Vite storefront](http://localhost:5500/). The port is fixed so a conflict produces an error. Use Vite to resolve the npm imports and serve the static files. On Windows, Git Bash works with these commands. If PowerShell blocks npm.ps1, use npm.cmd and npx.cmd.

For a populated storefront, run the Java 17 Spring Boot backend with its MySQL database according to the backend repository. The default API origin is `http://localhost:8080`. No .env file is needed for this setup. The frontend starts independently, but catalog and customer operations require that API. To evaluate the frontend without any backend, run the mocked tests below.

## API configuration

To change the API, copy `.env.example` to `.env.local` in the project root and set `VITE_API_URL` to the trusted HTTP(S) origin, including the port if needed. Omit paths and credentials. The API must allow requests from the frontend origin. Restart Vite after changes and rebuild before previewing.

Vite embeds client settings at build time. Treat all `VITE_` variables as public. Keep secrets, account credentials, database settings and signing keys out of the frontend. The client attaches bearer tokens only to protected API calls. Templates and images load from the frontend.

Favorites are saved as product IDs in this browser, with separate lists for guests and each signed-in account. They are device-local and do not sync across browsers. The Favorites page reads prices and availability from the catalog.

## Verification

Install the Playwright browser once after npm ci, and again if Playwright changes its browser version. On Linux, use `npx playwright install --with-deps --only-shell chromium` if system libraries are missing.

```sh
npx playwright install --only-shell chromium
npm run check
```

| Command                | Purpose                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------- |
| `npm run lint`         | ESLint for application code, tests and configuration                               |
| `npm run format:check` | Check Prettier formatting                                                          |
| `npm run format`       | Apply Prettier to maintained files. Preserves Mustache markup and generated assets |
| `npm test`             | Run Vitest once                                                                    |
| `npm run test:e2e`     | Build and run the Chromium suite against Vite dev and production preview           |
| `npm run check`        | Run lint, formatting checks, unit tests, build and browser tests                   |

Playwright starts isolated servers on 127.0.0.1 ports 5510 and 4174. Leave those ports free. The browser loads real frontend assets. Playwright intercepts API calls and keeps fixture accounts, carts and profiles in memory. The default suite requires no running backend, MySQL or credentials. GitHub Actions runs these checks on pull requests and pushes to main with read-only repository access.

## Production build

```sh
npm run build
npm run preview
```

Open [local production preview](http://localhost:4173/). Vite creates `dist/` for serving at the root of an origin. It bundles JS, CSS, Inter, Playfair Display and Font Awesome, copies `public/images` and `public/templates` without renaming them, and emits `third-party-licenses.txt`. Preview is for local verification. The workflow does not deploy.

## Architecture and limitations

- The HTML entry loads `js/application.js` as an ES module. It coordinates view changes and delegated template actions. Services handle Axios requests. Mustache 4 renders escaped values, sections and empty states. Use double braces for customer and catalog data.
- Bootswatch Sandstone supplies Bootstrap CSS. The application handles modal and cart interactions in vanilla JavaScript. The fonts come from Fontsource and Font Awesome Free. The responsive market layout lives in `css/main.css`.
- Add product JPEG filenames to `public/images/products/photos.json`. Unknown images use `public/images/brand/product-placeholder.svg`. The unfiltered catalog determines the price ceiling.
- Authentication uses localStorage. Browser-side expiration checks complement server-side verification. Logout clears the active tab. Other tabs do not automatically synchronize.
- Chromium tests cover mocked account isolation. Live account isolation still needs a separate check. For any live writes, first verify that the backend points to the disposable `grocerystore_smoke_pr25` database and use two explicitly configured disposable accounts. In one tab, change the first account's profile and cart, sign out, then sign in as the second account. Verify that only the second account's profile and cart appear, including after refresh. Never use real customer records.
