// artifact 빌드(dist-artifact)를 HTML 파일 하나로 합친다.
// 스크립트·스타일·아이콘을 모두 index.html 안에 넣어, 별도 파일을 불러오지 못하는 화면에서도 열리게 한다.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'dist-artifact';
const htmlPath = join(dir, 'index.html');
let html = await readFile(htmlPath, 'utf8');

const scriptMatch = html.match(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/);
const styleMatch = html.match(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/);
if (!scriptMatch || !styleMatch) throw new Error('빌드 결과에서 스크립트나 스타일 태그를 찾지 못했어요.');

const js = (await readFile(join(dir, scriptMatch[1]), 'utf8')).replace(/<\/script/gi, '<\\/script');
const css = await readFile(join(dir, styleMatch[1]), 'utf8');
const icon = (await readFile(join(dir, 'favicon.png'))).toString('base64');

html = html
  .replace(scriptMatch[0], () => '')
  .replace(styleMatch[0], () => `<style>${css}</style>`)
  .replace(/<link rel="icon" type="image\/png" href="[^"]*" \/?>/, () => `<link rel="icon" type="image/png" href="data:image/png;base64,${icon}" />`)
  .replace('</body>', () => `<script type="module">${js}</script>\n  </body>`);

await writeFile(join(dir, 'index.single.html'), html);
console.log(`index.single.html: ${(html.length / 1024).toFixed(0)} KB`);
