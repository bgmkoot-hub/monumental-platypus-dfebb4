import { mkdir, rm, cp } from 'node:fs/promises';
import { build } from 'esbuild';

const files = ['index.html', 'reserveren', 'beeldbank', 'beheer/index.html', '404.html', 'styles.css', 'site.js', 'collectie.js', 'collection-rules.mjs', 'favicon.svg', 'robots.txt', 'sitemap.xml', 'images', 'content'];
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
for (const file of files) await cp(file, `dist/${file}`, { recursive: true });
await build({ entryPoints: ['beheer/beheer.js'], outfile: 'dist/beheer/beheer.js', bundle: true, format: 'esm', platform: 'browser', minify: true });
console.log('Durfboot static build gereed in dist/');
