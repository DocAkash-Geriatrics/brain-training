import { launch, newPage, register } from './helpers.mjs';
const b = await launch(); const p = await newPage(b);
await p.screenshot({ path: '/tmp/s1.png' });
await register(p);
console.log('hash', await p.evaluate(() => location.hash));
await p.screenshot({ path: '/tmp/s2.png', fullPage: true });
console.log('errors', p.errors);
await b.close();
