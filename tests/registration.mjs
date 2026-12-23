import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
const db = createClient(process.env.CLOUD_URL, process.env.CLOUD_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const name = 'nxqa_' + randomBytes(7).toString('hex'),
  password = randomBytes(20).toString('base64url')
console.log('Disposable username', name)
const register = async () => db.functions.invoke('nexora-register', { body: { name, password } })
const r = await register()
if (r.error) {
  console.log(r.error.context?.status, (await r.error.context?.text?.())?.slice(0, 160))
  process.exit(1)
}
assert.equal(r.data.code, 'created')
const credentials = { email: 'nx-' + name + '@accounts.invalid', password }
const { data, error } = await db.auth.signInWithPassword(credentials)
assert.ifError(error)
assert.equal((await db.from('profiles').select('name').eq('id', data.user.id).single()).data.name, name)
assert.equal((await db.from('my_permissions').select().single()).data.moderator, false)
assert.equal((await register()).error?.context?.status, 409)
assert.ifError((await db.auth.signOut()).error)
console.log('Signup, login, profile, restricted role, duplicate and logout OK')
