# Deploy Cartiva (Vercel + Render + MongoDB Atlas)

Keep the repository structure: Cartiva/ is the app root. Never commit secrets or node_modules.

1. Create a dedicated cartiva_store database in MongoDB Atlas. Configure a database user and backend network access. Store the connection URI in a private environment variable.
2. To preserve product/photo associations, migrate your existing local database using MongoDB Database Tools: mongodump --uri="mongodb://127.0.0.1:27017/cartiva_store" --out=backup; mongorestore --uri="YOUR_ATLAS_CONNECTION_URI" --nsInclude="cartiva_store.*" backup. Use an empty destination, do not use --drop, and change default demo passwords before publication. Never commit the backup. The repository has 239 raster photos but no matching database export.
3. Create a Render Node Web Service connected to this repo, root Cartiva, build npm ci, start npm start, health check /api/health. Configure NODE_ENV=production, MONGO_URI, CLIENT_URL=https://cartiva-s.vercel.app, and JWT_SECRET (unique random 32+ character secret). Render supplies PORT. Verify /api/health, /api/categories and /api/products.
4. Replace the placeholder HTTPS Render host in Cartiva/vercel.json with the actual deployed backend origin, keeping /api/:path*. Do not leave the placeholder in production.
5. Vercel settings: root Cartiva, framework Vite, build npm run build, output client/dist, install npm ci or npm install. Redeploy and verify /api/health, /api/categories, /api/products, /shop?categoryName=Electronics, login, cart and checkout. Hosted order updates poll every 30 seconds.

## Optional fresh catalogue
Only if no existing database: set MONGO_URI and a unique DEMO_ADMIN_PASSWORD (12–72 bytes) privately, run npm ci and npm run seed:cloud. This seeds the original 250 illustrated demo products into a completely empty Atlas database and creates admin@cartiva.demo. Customers register normally. Do not use this on an existing database.

## Validation limitations
Full npm build, cloud database, login cookies and live deployment still need verification. No cloud credentials are included.
