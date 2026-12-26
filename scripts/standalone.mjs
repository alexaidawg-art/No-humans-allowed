import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Bundle only Vite's own generated files into a portable offline HTML.
const root = 'dist'
let html = await readFile(join(root, 'index.html'), 'utf8')
const script = html.match(/<script\b[^>]*src="\.\/([^"]+\.js)"[^>]*><\/script>/)
const style = html.match(/<link\b[^>]*href="\.\/([^"]+\.css)"[^>]*>/)
if (!script || !style || !script[1].startsWith('assets/') || !style[1].startsWith('assets/')) {
  throw new Error('Unexpected production bundle layout')
}
const js = (await readFile(join(root, script[1]), 'utf8')).replace(/<\/script/gi, '<\\/script')
const css = (await readFile(join(root, style[1]), 'utf8')).replace(/<\/style/gi, '<\\/style')
const icon = Buffer.from(await readFile(join(root, 'favicon.svg'))).toString('base64')
html = html.replace(script[0], () => `<script type="module">${js}</script>`)
  .replace(style[0], () => `<style>${css}</style>`)
  .replace(/href="\.\/favicon\.svg"/, `href="data:image/svg+xml;base64,${icon}"`)
await writeFile(join(root, 'no-humans-allowed.html'), html, 'utf8')
console.log('Standalone offline lounge: dist/no-humans-allowed.html')
