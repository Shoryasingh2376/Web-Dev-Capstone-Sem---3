import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { connectDB, User, Category, Product } from './models.js';
import router, { logger, errorHandler, verifyAccess } from './routes.js';
import { storeEvents } from './controllers.js';

// In cloud hosting use dashboard environment variables; never write secrets to disk.
if (process.env.NODE_ENV === 'production' || process.env.RENDER) {
    dotenv.config();
    if (!process.env.MONGO_URI || !process.env.CLIENT_URL || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || /^(replace_with|PASTE_)/.test(process.env.JWT_SECRET)) {
        throw new Error('Configure MONGO_URI, CLIENT_URL and a strong JWT_SECRET before starting production.');
    }
} else {
    if (!existsSync('.env')) writeFileSync('.env', readFileSync('.env.example'));
    const env = readFileSync('.env', 'utf8');
    const secret = process.env.JWT_SECRET || dotenv.parse(env).JWT_SECRET;
    if (!secret || secret.length < 32 || /^(replace_with|PASTE_)/.test(secret)) {
        process.env.JWT_SECRET = randomBytes(32).toString('hex');
        writeFileSync('.env', env.replace(/^\s*JWT_SECRET\s*=.*$/gm, '') + '\nJWT_SECRET=' + process.env.JWT_SECRET + '\n');
    }
    dotenv.config();
}

if (/(?:\/atelier_shop|\/shopverse|\/marketmosaic_store)(?:[?/#]|$)/i.test(process.env.MONGO_URI || '')) throw new Error('Use a separate cartiva_store database.');
await connectDB();
if (process.argv.includes('--setup')) {
    if (process.env.NODE_ENV === 'production' || process.env.RENDER) throw new Error('Local demo setup is disabled in production. Use the cloud seed script or import your database.');
    // Only create missing demo accounts and categories.
    for (const role of ['Admin', 'Customer']) {
        const email = role.toLowerCase() + '@cartiva.demo';
        const password = process.env[`DEMO_${role.toUpperCase()}_PASSWORD`] || (role === 'Admin' ? 'CartivaAdmin@2026' : 'CartivaCustomer@2026');
        if (!await User.exists({ email }))
            await User.create({ name: 'Demo ' + role, email, role, passwordHash: await bcrypt.hash(password, 10) });
    }
    // The setup command imports matching product photos after creating demo users.
    // Do not seed the old SVG products into a fresh database.
    console.log('Cartiva accounts ready. Starting the photo catalogue import next.');
    await mongoose.disconnect();
 } else {
    startServer();
    if (process.env.RENDER && process.env.CARTIVA_IMPORT_PHOTOS === '1') {
        const { spawn } = await import('node:child_process');
        const child = spawn(process.execPath, ['update-product-photos.mjs'], { stdio: 'inherit' });
        child.on('error', () => console.error('Photo migration failed to start'));
        child.on('exit', code => console.log('Photo migration exited:', code));
    }
}

function startServer() {
    const app = express();
    const origin = process.env.CLIENT_URL || 'http://localhost:5190';
    app.disable('x-powered-by');
    app.use(cors({ origin, credentials: true }), express.json({ limit: '100kb' }), cookieParser(), logger);
    app.use('/api/auth', (req, res, next) => {
        if (req.headers.origin && req.headers.origin !== origin) return res.status(403).json({ message: 'Origin not allowed' });
        next();
    });
    const artwork = JSON.parse(readFileSync(new URL('../client/artwork.json', import.meta.url), 'utf8'));
    app.use('/products/photos', express.static(fileURLToPath(new URL('../client/photos/', import.meta.url)), { index: false }));
    app.get('/products/:file', (req, res) => {
        if (!Object.hasOwn(artwork, req.params.file)) return res.sendStatus(404);
        res.type('svg').set('X-Content-Type-Options', 'nosniff').send(artwork[req.params.file]);
    });
    app.get('/api/health', (req, res) => res.json({ message: 'Cartiva API is running' }));
    app.use('/api', router);
    app.use((req, res) => res.status(404).json({ message: 'Route not found' }));
    app.use(errorHandler);
    const server = createServer(app);
    const io = new Server(server, { cors: { origin, credentials: true } });
    io.use(async (socket, next) => {
        try { socket.user = await verifyAccess(socket.handshake.auth.token); next(); }
        catch { next(new Error('Unauthorized')); }
    });
    io.on('connection', socket => {
        socket.join('user:' + socket.user._id);
        if (socket.user.role === 'Admin') socket.join('admins');
    });
    storeEvents.on('order', order => io.to('user:' + order.userId).to('admins').emit('orderChanged', { id: String(order._id) }));
    server.listen(process.env.PORT || 5200, '0.0.0.0', () => console.log('Cartiva API started'));
}
