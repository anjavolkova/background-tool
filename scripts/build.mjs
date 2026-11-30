// Builds the Figma plugin UI: index.html with every local <script src> inlined,
// plus a flag that switches exports from downloads to "place in Figma".
// Usage: node scripts/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let html = readFileSync(join(root, 'index.html'), 'utf8');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
  const code = readFileSync(join(root, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script>/* ${src} */\n${code}\n</script>`;
});
html = html.replace('<script>', '<script>window.BACKDROP_FIGMA = true;</script>\n<script>');
writeFileSync(join(root, 'figma-plugin', 'ui.html'), html);
// Zip the plugin so the web page can offer it as one download
import('node:child_process').then(({ execFileSync }) => {
  execFileSync('python3', ['-c', `import zipfile,sys\nz=zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED)\nfor f in ['manifest.json','code.js','ui.html']: z.write(sys.argv[2]+'/'+f,'backdrop-figma-plugin/'+f)`, join(root, 'backdrop-figma-plugin.zip'), join(root, 'figma-plugin')]);
});
console.log('figma-plugin/ui.html written (' + Math.round(html.length / 1024) + ' KB)');
