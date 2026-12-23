const { JSDOM } = require('jsdom')
const fs = require('node:fs'),
  assert = require('node:assert/strict')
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
const { randomBytes } = require('node:crypto')
async function test() {
  const user = 'nxqa_' + randomBytes(7).toString('hex'),
    password = randomBytes(20).toString('hex')
  console.log('Disposable username', user)
  const first = app(),
    other = app()
  await wait(3000)
  await first.click('#access [data-do=join]')
  await first.click('#panel [data-do=emailJoin]')
  assert(first.$('#auth input[type=email]'))
  await first.click('#panel [data-do=join]')
  await first.submit('#auth', { handle: user, password })
  await first.until('#access [data-do=profile]')
  console.log('Username registration via UI passed')
  await first.click('nav [data-do=support]')
  await first.submit('#ticket',{body:'Private support test'})
  await first.until('#panel .entry p', e=>e.textContent==='Private support test')
  console.log('Support request saved and reloaded')
  await other.click('#access [data-do=login]')
  assert(other.$('#panel.sheet'))
  assert.deepEqual(
    [...other.w.document.querySelectorAll('#choices button')].map((b) => b.dataset.id),
    ['google', 'apple', 'email'],
  )
  await other.click('#choices [data-id=email]')
  await other.submit('#auth', { email: user, password })
  await other.until('#access [data-do=profile]')
  console.log('Method order, username login via second session passed')
}
test()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message.slice(0, 100))
    process.exit(1)
  })
