// Run against a disposable project with three preconfirmed fixture accounts.
// Account three needs a profile and a moderator grant. Never pass real user accounts.
import { createClient } from '@supabase/supabase-js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const [fixture, jpg, mp4] = process.argv.slice(2)
const users = JSON.parse(fs.readFileSync(fixture))
assert(users.length === 3 && users.every((u) => u.email.endsWith('@example.invalid')))
function client() {
  return createClient(process.env.CLOUD_URL, process.env.CLOUD_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
const [a, b, c, guest] = Array.from({ length: 4 }, client)
const [A, B] = users.map((u) => u.id)
let checks = 0
async function ok(q) {
  const { data, error } = await q
  if (error) throw Error(error.code + ' ' + error.message)
  checks++
  return data
}
async function denied(q) {
  const { error, data } = await q
  assert(error || data?.length === 0, 'unexpected access')
  checks++
}
const bucket = (d) => d.storage.from('nexora-media')
const tag = randomUUID().slice(0, 8)
const paths = []
try {
  await Promise.all(
    [a, b, c].map((db, i) =>
      ok(db.auth.signInWithPassword({ email: users[i].email, password: users[i].password })),
    ),
  )
  console.log('Three logins OK')
  await Promise.all(
    [a, b].map((db, i) =>
      ok(
        db
          .from('profiles')
          .insert({ name: 'nxqa_' + users[i].id.slice(0, 8) })
          .select(),
      ).catch(async () => {
        assert((await ok(db.from('profiles').select().eq('id', users[i].id))).length)
      }),
    ),
  )
  await ok(a.from('profiles').update({ bio: 'Nexora test' }).eq('id', A))
  await denied(b.from('profiles').update({ bio: 'No' }).eq('id', A).select())
  assert(!(await ok(a.from('my_permissions').select().single())).moderator)
  assert((await ok(c.from('my_permissions').select().single())).moderator)
  const sample = { title: 'QA ' + tag, body: 'Temporary automated check', topic: 'Other' }
  await denied(guest.from('posts').insert(sample))
  await denied(a.from('posts').insert({ ...sample, topic: 'Invalid' }))
  const p = (await ok(a.from('posts').insert(sample).select().single())).id
  await denied(b.from('posts').delete().eq('id', p).select())
  await denied(b.from('posts').update({ title: 'No' }).eq('id', p).select())
  await ok(a.from('posts').update({ title: tag }).eq('id', p))
  let reply = (await ok(b.from('comments').insert({ post: p, body: 'Reply' }).select().single())).id
  await ok(b.from('comments').update({ body: 'Edited' }).eq('id', reply))
  await ok(b.from('votes').upsert({ post: p, value: 1 }))
  await ok(b.from('follows').upsert({ target: A }, { ignoreDuplicates: true }))
  const row = await ok(guest.from('timeline').select().eq('id', p).single())
  assert(row.score === 1 && row.comments === 1 && row.title === tag)
  let alerts = await ok(
    a.from('alerts').select('*,profiles!alerts_actor_fkey(name),posts(title)').eq('actor', B),
  )
  assert(['follow', 'vote', 'comment'].every((k) => alerts.some((x) => x.kind === k)))
  await denied(b.from('alerts').select().eq('recipient', A))
  await ok(a.from('alerts').update({ seen: true }).eq('recipient', A))
  console.log('Profile, moderation rights, feed, replies, voting, follow and alerts OK')
  const msg = await ok(a.from('messages').insert({ recipient: B, body: tag }).select().single())
  assert((await ok(b.from('inbox').select().eq('peer', A).single())).unread >= 1)
  await denied(c.from('messages').select().eq('id', msg.id))
  await denied(guest.from('messages').select())
  await denied(a.from('messages').update({ seen: true }).eq('id', msg.id).select())
  await ok(b.from('messages').update({ seen: true }).eq('sender', A))
  await ok(b.from('blocks').insert({ target: A }))
  await denied(a.from('messages').insert({ recipient: B, body: 'blocked' }))
  await ok(b.from('blocks').delete().eq('target', A))
  await ok(b.from('messages').insert({ recipient: A, body: 'Reply' }))
  await ok(b.from('reports').insert({ post: p, reason: tag }))
  await denied(a.from('reports').select().eq('post', p))
  const report = await ok(
    c.from('reports').select('*,posts(title,body,media),comments(body,post)').eq('post', p).single(),
  )
  await ok(c.from('reports').update({ resolved: true }).eq('id', report.id))
  await ok(c.from('posts').delete().eq('id', p).select().single())
  console.log('DM privacy, read receipts, blocking, reports, moderator deletion OK')
  for (const [file, type, ext] of [
    [jpg, 'image/jpeg', 'jpg'],
    [mp4, 'video/mp4', 'mp4'],
  ]) {
    const direct = A + '/' + randomUUID() + '.' + ext
    const bytes = fs.readFileSync(file)
    await denied(bucket(b).upload(direct, bytes, { contentType: type }))
    await denied(bucket(a).upload(direct, bytes, { contentType: type }))
    const send = body => a.functions.invoke('nexora-upload?ext='+ext, {body:new Blob([body])})
    await denied(send('plain text'))
    const {path} = await ok(send(bytes))
    assert(path.startsWith(A+'/'))
    paths.push(path)
    await denied(bucket(guest).createSignedUrl(path, 60))
    let post = await ok(
      a
        .from('posts')
        .insert({ ...sample, media: path })
        .select()
        .single(),
    )
    let [link] = await ok(bucket(guest).createSignedUrls([path], 60))
    assert(link.signedUrl)
    let response = await fetch(link.signedUrl)
    assert(response.ok && (await response.arrayBuffer()).byteLength>0)
    await ok(a.from('posts').delete().eq('id', post.id))
    console.log(type, 'uploaded and downloaded OK')
  }
  console.log(checks, 'operations verified')
} finally {
  if (paths.length) console.log('removed uploads:', (await bucket(a).remove(paths)).data?.length)
  await Promise.all([a, b, c].map((d) => d.auth.signOut({ scope: 'local' })))
}
