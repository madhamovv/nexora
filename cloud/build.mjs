import fs from 'node:fs'
import {build} from 'esbuild'
const read=file=>fs.readFileSync(file,'utf8')
const template=read('index.html')
const social=read('social.js')
 .replace(/async function apiCall[\s\S]*?function report/,'function report')
 .replace(':`<input aria-label="Username"',':`<input type="email" placeholder="Email" required autocomplete="email"><input ${register?"required":"hidden disabled"} aria-label="Username"')
 .replace('autocomplete="username" required','autocomplete="username"')
 .replace('name:fields[1].value,password:fields[2].value','email:fields[1].value.trim(),name:fields[2].value,password:fields[3].value')
const source=template.split('<script>')[1].split('</script>')[0].replace('/* SOCIAL */',()=>social)
const html=template.split('<script>')[0].replace('<html lang','<html data-server="1" lang')+'<script src="/main.js"></script></html>'
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/index.html',html)
if (!process.env.CLOUD_URL || !process.env.CLOUD_KEY) {
 fs.writeFileSync('dist/index.html',template.split('<script>')[0]+'<script src="/main.js"></script></html>')
 fs.writeFileSync('dist/main.js',template.split('<script>')[1].split('</script>')[0])
 process.exit(0)
}
const code=read('cloud/adapter.js')+'\n'+source
fs.writeFileSync('generated.mjs',code)
await build({entryPoints:['generated.mjs'],bundle:true,outfile:'dist/main.js',define:{CLOUD_KEY:JSON.stringify(process.env.CLOUD_KEY),CLOUD_URL:JSON.stringify(process.env.CLOUD_URL)}})
