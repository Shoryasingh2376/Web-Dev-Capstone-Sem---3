import { mkdir, cp, readFile, writeFile } from 'node:fs/promises';
const base = new URL('./client/public/products/', import.meta.url);
await mkdir(base, { recursive: true });
const artwork = JSON.parse(await readFile(new URL('./client/artwork.json', import.meta.url), 'utf8'));
for (const [name, svg] of Object.entries(artwork)) {
    if (!/^[\w-]+\.svg$/.test(name)) throw new Error('Invalid artwork name');
    await writeFile(new URL(name, base), svg);
}
await cp(new URL('./client/photos/', import.meta.url), new URL('photos/', base), { recursive: true });
console.log('Product assets prepared.');
