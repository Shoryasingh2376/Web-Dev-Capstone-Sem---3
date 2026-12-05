// Explicit opt-in: seed the original illustrated demo catalogue into an EMPTY cloud database.
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { readFile } from 'node:fs/promises';
import { connectDB, User, Category, Product } from './models.js';
try {
    if (!process.env.MONGO_URI?.startsWith('mongodb+srv://')) throw new Error('Set MONGO_URI to your Atlas connection string.');
    await connectDB();
    if (await Product.exists({}) || await Category.exists({}) || await User.exists({})) throw new Error('Database is not empty. Import your existing catalogue instead; nothing was changed.');
    const password = process.env.DEMO_ADMIN_PASSWORD;
    if (!password || password.length < 12 || Buffer.byteLength(password) > 72 || password === 'CartivaAdmin@2026') throw new Error('Set a unique DEMO_ADMIN_PASSWORD (12–72 bytes).');
    const rows = JSON.parse(await readFile(new URL('../client/catalog.json', import.meta.url), 'utf8'));
    const categories = new Map();
    for (const name of new Set(rows.map(p => p.category))) {
        const cat = await Category.create({name, slug: name.toLowerCase()});
        categories.set(name, cat._id);
    }
    await Product.insertMany(rows.map(({category, ...p}) => ({...p, categoryId: categories.get(category)})));
    await User.create({name:'Cartiva Admin',email:'admin@cartiva.demo',role:'Admin',passwordHash:await bcrypt.hash(password,12)});
    console.log(`Seeded ${rows.length} illustrated demo products. Customers can register normally.`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await mongoose.disconnect(); }
