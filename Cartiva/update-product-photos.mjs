// One-time catalogue upgrade for the local Cartiva project.
// Run from the folder containing package.json: node update-product-photos.mjs
import 'dotenv/config';
import mongoose from 'mongoose';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Category, Product, connectDB } from './server/models.js';

const TARGET = 250;
const BATCH = 'cartiva-photos-v1';
const photoDir = new URL('./client/photos/', import.meta.url);
const sources = [
    ['DummyJSON', ['https://dummyjson.com/products?limit=0', 'https://raw.githubusercontent.com/Ovi/DummyJSON/master/database/products.json']],
    ['Free Ecommerce Products', ['https://kolzsticks.github.io/Free-Ecommerce-Products-Api/main/products.json']],
    ['Fake Store API', ['https://fakestoreapi.com/products']]
];
const clean = x => String(x || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const key = x => clean(x).toLowerCase();
function department(p) {
    const category = key(p.category?.name || p.category);
    const name = key(p.title || p.name);
    if (/motorcycle|vehicle/.test(category)) return null;
    if (/bag|backpack|luggage|suitcase|travel/.test(category + ' ' + name)) return 'Travel';
    if (/sport|fitness|exercise|workout/.test(category)) return 'Fitness';
    if (/electronic|gadget|laptop|smartphone|tablet|mobile|computer/.test(category)) return 'Electronics';
    if (/beauty|skin.?care|fragrance|personal care|cosmetic/.test(category)) return 'Beauty';
    if (/grocer|food/.test(category)) return 'Groceries';
    if (/home|furniture|kitchen/.test(category)) return 'Homeware';
    if (/fashion|apparel|clothing|shirt|shoe|watch|jewel|sunglass|dress|tops|accessor/.test(category)) return 'Fashion';
    return null;
}
function candidate(p) {
    const name = clean(p.title || p.name).slice(0, 120);
    const category = department(p);
    const urls = [...new Set([p.thumbnail, p.images?.[0]?.url || p.images?.[0], p.image].filter(x => typeof x === 'string' && x.startsWith('https://')))];
    const cost = Number(p.price ?? Number(p.priceCents) / 100);
    if (!name || !category || !urls.length || !Number.isFinite(cost) || cost <= 0) return null;
    const stock = Number(p.stock ?? 25);
    return { name, category, urls, price: Math.min(1000000, Math.max(99, Math.round(cost * 85))), stock: Number.isFinite(stock) ? Math.max(0, Math.min(100000, Math.floor(stock))) : 25, description: (clean(p.description).length >= 5 ? clean(p.description) : `${name} — Cartiva demo listing.`).slice(0, 2000), variants: ['Standard'], status: 'Active' };
}
async function readSource(label, urls) {
    for (const url of urls) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(35000) });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const json = await res.json();
            const rows = Array.isArray(json) ? json : json.products;
            if (!Array.isArray(rows)) throw new Error('Unexpected response');
            console.log(`${label}: ${rows.length} source listings`);
            return rows.map(candidate).filter(Boolean);
        } catch (e) { console.warn(`${label}: ${e.message}`); }
    }
    return [];
}
function imageExtension(buf) {
    if (buf.length < 1500) return null;
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
    if (buf.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
    if (buf.toString('ascii', 4, 8) === 'ftyp' && /avif|avis/.test(buf.toString('ascii', 8, 32))) return 'avif';
    return null;
}
async function download(urls) {
    for (const url of urls) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
            if (!res.ok || !/^image\/(jpeg|png|webp|avif)(;|$)/i.test(res.headers.get('content-type') || '')) continue;
            if (Number(res.headers.get('content-length')) > 8000000) continue;
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length > 8000000) continue;
            const ext = imageExtension(buf);
            if (!ext) continue;
            const hash = createHash('sha256').update(buf).digest('hex');
            const file = `${hash}.${ext}`;
            await writeFile(new URL(file, photoDir), buf);
            return { hash, path: '/products/photos/' + file };
        } catch { /* Try the next source image. */ }
    }
    return null;
}
async function main() {
    if (process.env.RENDER && process.env.CARTIVA_IMPORT_PHOTOS === '1') {
        if (!process.env.MONGO_URI?.startsWith('mongodb+srv://')) throw new Error('Cloud Atlas URI required.');
    } else if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):27017\/cartiva_store(?:\?|$)/i.test(process.env.MONGO_URI || '')) {
        throw new Error('Local Cartiva URI required.');
    }
    await connectDB();
    await mkdir(photoDir, { recursive: true });
    const original = JSON.parse(await readFile(new URL('./client/catalog.json', import.meta.url), 'utf8'));
    const existing = await Product.find().select('name images status +catalogBatch +catalogImageHash').lean();
    const imported = existing.filter(p => p.catalogBatch === BATCH);
    const names = new Set(existing.map(p => key(p.name)));
    const hashes = new Set(imported.map(p => p.catalogImageHash).filter(Boolean));
    // Repair missing files if the same database is used with a newly extracted project.
    for (const p of imported) {
        const file = p.images[0]?.split('/').pop();
        if (file && /^[a-f0-9]{64}\.(jpg|png|webp|avif)$/.test(file)) {
            try { await readFile(new URL(file, photoDir)); }
            catch { names.delete(key(p.name)); hashes.delete(p.catalogImageHash); }
        }
    }
    const rows = (await Promise.all(sources.map(([label, urls]) => readSource(label, urls)))).flat();
    const unique = new Map();
    for (const p of rows) if (!unique.has(key(p.name))) unique.set(key(p.name), p);
    const importedNames = new Set(imported.map(p => key(p.name)));
    const queue = [...unique.values()].filter(p => !names.has(key(p.name))).sort((a,b) => Number(importedNames.has(key(b.name))) - Number(importedNames.has(key(a.name))));
    const chosen = [];
    let newCount = 0;
    for (let i = 0; i < queue.length; i += 10) {
        if (imported.length + newCount >= TARGET && !importedNames.has(key(queue[i].name))) break;
        const group = await Promise.all(queue.slice(i, i + 10).map(async p => ({ p, photo: await download(p.urls) })));
        for (const { p, photo } of group) {
            if (!photo || names.has(key(p.name)) || hashes.has(photo.hash)) continue;
            const repair = importedNames.has(key(p.name));
            if (!repair && imported.length + newCount >= TARGET) continue;
            if (!repair) newCount++;
            names.add(key(p.name)); hashes.add(photo.hash);
            chosen.push({ ...p, images: [process.env.RENDER ? p.urls[0] : photo.path], catalogBatch: BATCH, catalogImageHash: photo.hash });
        }
        console.log(`Downloaded ${chosen.length} distinct product photos this run.`);
    }
    for (const p of chosen) {
        const { category, urls, ...fields } = p;
        const c = await Category.findOneAndUpdate({ slug: category.toLowerCase() }, { $setOnInsert: { name: category, slug: category.toLowerCase() } }, { upsert: true, new: true });
        const old = imported.find(x => key(x.name) === key(p.name));
        if (old) {
            await Product.updateOne({ _id: old._id }, { $set: { images: fields.images, catalogImageHash: fields.catalogImageHash } }, { runValidators: true });
        } else {
            await new Product({ ...fields, categoryId: c._id }).save();
        }
    }
    const active = await Product.find({ catalogBatch: BATCH, status: 'Active' }).select('images').lean();
    let total = 0;
    for (const p of active) {
        const file = p.images[0]?.split('/').pop();
        if (process.env.RENDER && p.images[0]?.startsWith('https://')) { total++; continue; }
        if (!file || !/^[a-f0-9]{64}\.(jpg|png|webp|avif)$/.test(file)) continue;
        try { await readFile(new URL(file, photoDir)); total++; } catch { /* Missing local photo; do not count it as available. */ }
    }
    // Keep existing products intact if the download mostly failed.
    // A fresh installation seeds no illustration products at all.
    if (total >= 50) {
        // Archive only the exact original demo listings. Never delete users, orders or custom items.
        const result = await Product.bulkWrite(original.map(p => ({ updateOne: { filter: { name: p.name, description: p.description, images: p.images, status: 'Active' }, update: { $set: { status: 'Archived' } } } })));
        console.log(`Archived ${result.modifiedCount} old illustration listings.`);
    } else {
        console.warn('Fewer than 50 usable photo listings. Existing demo products, if any, were kept. Check internet access and rerun npm run setup.');
        process.exitCode = 1;
    }
    console.log(`Cartiva now has ${total} locally available photo listings (target: up to ${TARGET}).`);
    if (total < active.length) console.warn('Some database listings have missing photo files. Rerun npm run photos with internet access to repair them.');
    console.log('Photos are stored locally in client/photos. No image API is needed while shopping.');
    console.log('Restart the backend and frontend, then refresh the browser.');
}
try { await main(); } catch (error) { console.error('Photo update failed:', error.message); process.exitCode = 1; } finally { await mongoose.disconnect(); }
