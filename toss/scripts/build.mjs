// 웹 숨결(../index.html)을 토스 미니앱 번들(dist/)로 옮겨요. 웹 버전과 한 파일을 함께 써요.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const web = path.resolve(root, '..');
const dist = path.join(root, 'dist');

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await build({ entryPoints: [path.join(root, 'src/bridge.js')], bundle: true, format: 'iife', minify: true, target: ['es2019'], outfile: path.join(dist, 'toss-bridge.js') });

let html = await readFile(path.join(web, 'index.html'), 'utf8');
// 토스 안에서는 홈 화면 설치·웹 알림 대신 토스 기능을 써요
html = html.replace('<link rel="manifest" href="manifest.webmanifest">', '');
html = html.replace('<head>', '<head>\n<script>window.__SG_TOSS = true;</script>\n<script src="toss-bridge.js"></script>');
await writeFile(path.join(dist, 'index.html'), html);
await cp(path.join(web, 'icons'), path.join(dist, 'icons'), { recursive: true });
await cp(path.join(web, 'og.png'), path.join(dist, 'og.png'));
console.log('dist/ ready');
