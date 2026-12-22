import fs from 'node:fs'
import { build } from 'esbuild'
const read = (file) => fs.readFileSync(file, 'utf8')
const template = read('index.html')
const { CLOUD_KEY, CLOUD_URL } = process.env
if (!CLOUD_KEY?.startsWith('sb_publishable_') || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(CLOUD_URL || ''))
  throw Error('Missing Supabase URL or publishable key')
const shared = template.slice(template.indexOf('const icons='), template.indexOf('const label='))
if (!shared.includes('function guides()')) throw Error('Missing starter guides')
fs.mkdirSync('dist', { recursive: true })
const html = template
  .split('<dialog>')[0]
  .replace('</style>', '</style><link rel="stylesheet" href="/community.css">')
fs.writeFileSync(
  'dist/index.html',
  html +
    '<dialog id="panel"></dialog><div id="notice" role="status" hidden></div><script src="/main.js"></script></html>',
)
fs.copyFileSync('cloud/community.css', 'dist/community.css')
await build({
  stdin: {
    contents: shared + '\n' + read('cloud/adapter.js') + '\n' + read('cloud/app.js'),
    resolveDir: process.cwd(),
  },
  bundle: true,
  outfile: 'dist/main.js',
  minify: true,
  define: { CLOUD_KEY: JSON.stringify(CLOUD_KEY), CLOUD_URL: JSON.stringify(CLOUD_URL) },
})
