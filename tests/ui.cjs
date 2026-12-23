const { JSDOM } = require('jsdom')
const fs = require('node:fs'),
  assert = require('node:assert/strict')
const users = JSON.parse(fs.readFileSync(process.argv[2]))
assert.equal(users.length, 3)
assert(users.every((u) => u.email.endsWith('@example.invalid')))
const frames = []
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
function app() {
  const frame = new JSDOM(fs.readFileSync('dist/index.html', 'utf8'), {
    url: 'https://example.invalid',
    runScripts: 'outside-only',
  })
  frames.push(frame)
  const w = frame.window
  Object.assign(w, {
    fetch,
    Headers,
    Request,
    Response,
    TextEncoder,
    TextDecoder,
    WebSocket,
    AbortController,
    AbortSignal,
    structuredClone,
    scrollTo: () => {},
    confirm: () => true,
  })
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new w.Event('close'))
  }
  w.eval(fs.readFileSync('dist/main.js', 'utf8'))
  const $ = (selector) => w.document.querySelector(selector)
  async function until(selector, extra = () => true) {
    for (let i = 0; i < 240; i++) {
      const el = $(selector)
      if (el && extra(el)) return el
      const err = $('.warn')?.textContent || $('#notice:not([hidden])')?.textContent
      if (err) throw Error(selector + ' ' + err.slice(0, 110))
      await wait(100)
    }
    throw Error('Timed out ' + selector)
  }
  const click = async (selector) => (await until(selector, (e) => !e.disabled)).click()
  const submit = async (form, data) => {
    const f = await until(form)
    for (const [name, value] of Object.entries(data)) f.elements.namedItem(name).value = value
    f.requestSubmit()
  }
  return { $, until, click, submit, w }
}
async function login(i) {
  const page = app()
  await page.until('#status [data-do=refresh]')
  await wait(2300)
  await page.click('[data-do=join]')
  assert(page.$('#auth input[name=handle]').required)
  await page.click('#panel [data-do=login]')
  await page.click('#panel [data-id=email]')
  await page.submit('#auth', { email: users[i].email, password: users[i].password })
  await page.until('#access [data-do=profile]')
  return page
}
async function test() {
  const [a, b, c] = await Promise.all(users.map((_, i) => login(i)))
  const unique = 'Hello-' + Date.now()
  console.log('Signed in via form')
  await c.until('[data-do=admin]')
  assert(!a.$('[data-do=admin]'))
  await a.click('#create')
  await a.submit('#compose', { title: 'Nexora QA', body: '<b>plaintext</b>', topic: 'Other' })
  await a.until('article .posttitle', (e) => e.textContent === 'Nexora QA')
  assert(a.$('article p').textContent === '<b>plaintext</b>')
  await b.click('[data-do=refresh]')
  await b.until('article .posttitle', (e) => e.textContent === 'Nexora QA')
  await b.click('article .vote button')
  await b.until('article .vote b', (e) => e.textContent === '1')
  await b.click('article .posttitle')
  await b.submit('#reply', { body: 'UI test' })
  await b.until('#panel .entry p', (e) => e.textContent === 'UI test')
  console.log('Post, escaping, upvote and reply passed')
  await b.click('#panel .identity')
  await b.click('#panel [data-do=chat]')
  await b.submit('#dm', { body: unique })
  await b.until('#panel .thread', (e) => e.textContent.includes(unique))
  await a.click('nav [data-do=inbox]')
  await a.click('#panel [data-do=chat]')
  await a.until('.thread', (e) => e.textContent.includes(unique))
  await a.click('#panel .close')
  await a.click('nav [data-do=alerts]')
  await a.until('#panel [data-do=alert]')
  console.log('Inbox and notification passed')
  await b.click('#panel .close')
  await b.click('article [data-do=options]')
  await b.click('#panel [data-do=report]')
  await b.submit('#report', { reason: 'QA only' })
  await b.until('#notice:not([hidden])')
  await c.click('nav [data-do=admin]')
  await c.click('#panel [data-do=delete]')
  await c.until('#panel .empty')
  console.log('Report and moderator removal passed')
}
test()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message, e.stack?.split('\n').slice(1, 4))
    process.exit(1)
  })
