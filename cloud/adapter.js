import { createClient } from '@supabase/supabase-js'
const db = createClient(CLOUD_URL, CLOUD_KEY)
const files = db.storage.from('nexora-media')
const mediaTypes = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
}
const mediaLinks = new Map()
const table = (name) => db.from(name)
async function read(request) {
  const { data, error } = await request
  if (error) throw error
  return data
}
async function total(request) {
  const { count, error } = await request
  if (error) throw error
  return count
}
function countRows(name) {
  return table(name).select('*', { count: 'exact', head: true })
}
async function signMedia(rows) {
  const paths = rows.map((p) => p.media).filter((k) => k && !(mediaLinks.get(k)?.until > Date.now()))
  if (!paths.length) return
  const result = await read(files.createSignedUrls([...new Set(paths)], 3600))
  for (const item of result)
    if (item.signedUrl) mediaLinks.set(item.path, { url: item.signedUrl, until: Date.now() + 3300000 })
}
function format(file) {
  const ext=file.name.split('.').pop().toLowerCase()
  if (['stl','3mf'].includes(ext)) return ext
  return mediaTypes[file.type] === (ext==='jpeg'?'jpg':ext) ? mediaTypes[file.type] : null
}
async function upload(file) {
  let ext=format(file), body=file
  if(!ext || file.size>20971520) throw Error(mediaHint())
  if(file.type.startsWith('image/') && !['stl','3mf'].includes(ext)){
    const img=await createImageBitmap(file)
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,1920/Math.max(img.width,img.height))
    canvas.width=Math.max(1,Math.round(img.width*scale))
    canvas.height=Math.max(1,Math.round(img.height*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    img.close()
    body=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.94))
    ext='jpg'
  }
  const {data,error}=await db.functions.invoke('nexora-upload?ext='+ext,{body,headers:{'Content-Type':'application/octet-stream'}})
  if(error||!data?.path)throw Error(t('Fayl qabul qilinmadi. Format va hajmni tekshiring.', 'Upload rejected. Check file format and size.', 'Проверьте формат и размер файла.'))
  return data.path
}
async function removePost(id) {
  const p = await read(table('posts').delete().eq('id', id).select('media').single())
  if (p.media) await read(files.remove([p.media]))
}
async function getIdentity() {
  const session = (await read(db.auth.getSession())).session
  const id = session?.user.id
  if (!id) return { user: null, mod: false, subs: [], blocked: [] }
  const user = await read(table('profiles').select().eq('id', id).maybeSingle())
  if (!user) return { pending: session.user }
  const [permission, subscriptions, blocks] = await Promise.all([
    read(table('my_permissions').select().single()),
    read(table('follows').select('target').eq('fan', id)),
    read(table('blocks').select('target').eq('blocker', id)),
  ])
  return {
    user,
    mod: permission.moderator,
    subs: subscriptions.map((s) => s.target),
    blocked: blocks.map((b) => b.target),
  }
}
async function loadFeed(page) {
  let req = table('timeline').select()
  if (topics.includes(filter)) req = req.eq('topic', filter)
  if (filter === 'following')
    req = req.in('author_id', subs.length ? subs : ['00000000-0000-0000-0000-000000000000'])
  if (filter === 'saved') {
    const ids = [...saved].filter((id) => /^\d+$/.test(id))
    if (!ids.length) return []
    req = req.in('id', ids.slice(-200))
  }
  const search = $('#query').value.trim().replace(/^#/, '').slice(0, 80)
  const term = search.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim()
  if (term) {
    const key = topicName('Other').toLowerCase() === term.toLowerCase() ? 'Other' : term
    req = req.or(['title', 'body', 'author', 'topic'].map((k) => k + '.ilike.*' + key + '*').join(','))
  }
  const order = $('#sort').value
  if (order === 'score' || order === 'comments') req = req.order(order, { ascending: false })
  const items = await read(req.order('id', { ascending: false }).range(page * 24, page * 24 + 23))
  await signMedia(items)
  return items
}
async function getPeople(q = '') {
  let req = table('profiles').select('id,name,bio').order('name')
  if (user) req = req.neq('id', user.id)
  if (q) req = req.ilike('name', '%' + q.replace(/[^a-zA-Z0-9_]/g, '') + '%')
  return read(req.limit(30))
}
