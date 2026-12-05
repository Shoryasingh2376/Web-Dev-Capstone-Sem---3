# Cartiva — Everything you love, in one cart.

Complete React, Express and MongoDB e-commerce project. Amber, cream and brown interface, four-file MVC backend, independent `cartiva_store` database. Includes customer and admin login, cart, wishlist, mock checkout, order tracking, admin CRUD and Socket.IO.

## Start on Windows

Install Node.js (LTS) and MongoDB Community Server first. Make sure MongoDB is running and the computer has internet access for the first setup.

1. Extract this ZIP and open the inner `Cartiva` folder in VS Code. Select Command Prompt (CMD) in the terminal.
2. Run:

```cmd
npm install
npm run setup
```

Setup automatically creates `.env` with a random JWT secret, creates missing demo accounts, downloads matching raster product photos and imports the catalogue. The target is up to 250 distinct products, depending on the accessible public catalogues. Wait until setup completes. If photo downloads fail, check your internet connection and rerun `npm run setup`. No separate update ZIP is needed. A fresh database does not seed the original SVG illustration listings. Existing exact demo listings are archived only after at least 50 photo-backed products are available locally. Accounts, orders and custom products are preserved.

3. In the same terminal run:

```cmd
npm run server
```

4. Open a second terminal in the same folder and run:

```cmd
npm run dev
```

5. Open http://localhost:5190 in Chrome. API: http://localhost:5200/api/health.

For subsequent launches only use the server and dev commands. Keep MongoDB running. Photos are saved under `client/photos/`; retain this folder. To retry or repair downloads use `npm run photos`.

The package includes the official Rollup WebAssembly dependency override for the previous Windows native Rollup loading error. Other application control restrictions, if present, need separate investigation. Do not disable Windows security.

## Local demo accounts

- Admin: `admin@cartiva.demo` / `CartivaAdmin@2026`
- Customer: `customer@cartiva.demo` / `CartivaCustomer@2026`

Existing accounts keep their existing passwords. Change sample credentials before any public deployment. Payments are simulated: do not enter real financial details.

## Product photo sources

Public demo catalogues: https://dummyjson.com/docs/products, https://kolzsticks.github.io/Free-Ecommerce-Products-Api/, https://fakestoreapi.com/. The importer verifies the raster file type and deduplicates by content hash. First setup needs internet; normal product browsing uses the locally downloaded images. Image files are not bundled in this ZIP because the build environment could not reach the image servers. The exact product count depends on download success. Old artwork is retained only for legacy order and product references and image fallbacks.

## Validation

Source syntax and ZIP contents checked. Dependencies, live MongoDB, image downloads and browser flows must be tested on the local computer. This is an educational demo, not a production-ready commerce or payment system.
