const $ = (s) => document.querySelector(s),
  panel = $('#panel'),
  store = localStorage
let language = ['UZ', 'EN', 'RU'].includes(store.nexLang) ? store.nexLang : 'UZ'
const t = (a, b, c) => [a, b, c][['UZ', 'EN', 'RU'].indexOf(language)]
const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
let dark = store.nexTheme === 'dark',
  filter = 'all',
  saved = new Set(),
  user = null,
  mod = false,
  subs = [],
  blocked = [],
  people = []
let records = [],
  page = 0,
  more = false,
  feedSeq = 0,
  modalSeq = 0,
  badges = [0, 0],
  chatId = null,
  noticeTimer,
  previewURL,
  queryTimer
let recovery = location.hash.includes('type=recovery')
const saveID = () => 'nexora.bookmarks.' + (user?.id || 'guest')
const login = () => t('Kirish', 'Sign in', 'Войти'),
  join = () => t('Ro‘yxatdan o‘tish', 'Sign up', 'Регистрация')
const send = () => t('Yuborish', 'Send', 'Отправить'),
  save = () => t('Saqlash', 'Save', 'Сохранить')
const del = () => t('O‘chirish', 'Delete', 'Удалить'),
  edit = () => t('Tahrirlash', 'Edit', 'Изменить')
const write = () => t('Post yozish', 'New post', 'Создать пост'),
  reportLabel = () => t('Shikoyat', 'Report', 'Жалоба')
const inbox = () => t('Xabarlar', 'Messages', 'Сообщения'),
  bell = () => t('Bildirishnomalar', 'Notifications', 'Уведомления')
const members = () => t('A’zolar', 'Members', 'Участники'),
  loading = () => t('Yuklanmoqda…', 'Loading…', 'Загрузка…')
const mediaHint = () =>
  t('Rasm, video yoki 3D model', 'Image, video or 3D model', 'Фото, видео или 3D-модель') + ' · JPG, PNG, WebP, MP4, WebM, STL, 3MF · 20 MB'
const topicName = (k) =>
  ({
    Other: t('Boshqa', 'Other', 'Другое'),
    all: t('Bosh sahifa', 'Home', 'Главная'),
    following: t('Obunalar', 'Following', 'Подписки'),
    saved: t('Saqlangan', 'Saved', 'Сохранённое'),
  })[k] || k
const when = (v) =>
  new Date(v).toLocaleString(t('uz-UZ', 'en-GB', 'ru-RU'), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
const btn = (key, text, id = '', cls = '', title = '') =>
  `<button type="button" data-do="${key}" data-id="${esc(id)}" class="${cls}" ${title ? 'title="' + esc(title) + '" aria-label="' + esc(title) + '"' : ''}>${text}</button>`
const avatar = (name, lg = false) =>
  `<span class="avatar ${name === 'Nexora Lab' ? 'lab' : 'c' + (name.charCodeAt(0) % 4)} ${lg ? 'lg' : ''}">${esc(name === 'Nexora Lab' ? 'N' : name.slice(0, 2))}</span>`
const person = (id, name) =>
  btn('profile', avatar(name) + '<span class="ellipsis">@' + esc(name) + '</span>', id, 'identity')
const empty = (s) => '<div class="empty">' + s + '</div>'
const hot = (n) => (n ? '<span class="count hot">' + Math.min(99, n) + (n > 99 ? '+' : '') + '</span>' : '')
const primary = (text) => '<button type="submit" class="primary fill">' + text + '</button>'
const stack = (title, content) =>
  '<div class="row split topline"><h2>' +
  esc(title) +
  '</h2>' +
  btn('close', icon('x'), '', 'close', t('Yopish', 'Close', 'Закрыть')) +
  '</div>' +
  content +
  '<div class="warn" role="alert"></div>'
Object.assign(icons, {
  x: 'M6 6l12 12M18 6 6 18',
  people:
    'M2 21v-3a6 6 0 0 1 12 0v3 M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4a4 4 0 0 1 0 7m0 2a6 6 0 0 1 5 6v2',
  bell: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 21h4M12 1v2',
  up: 'M5 14l7-7 7 7',
  down: 'M5 10l7 7 7-7',
  refresh: 'M21 4v6h-6M21 10a9 9 0 1 0-2 8',
  shield: 'M12 2 3 6v6q1 6 9 10 8-4 9-10V6zM8 12l3 3 5-6',
  more: 'M5 12h.2 M12 12h.2 M19 12h.2',
  link: 'M9 15l6-6M10 6l2-2a5.6 5.6 0 0 1 8 8l-2 2M14 18l-2 2a5.6 5.6 0 0 1-8-8l2-2',
  following: 'M2 20v-2a6 6 0 0 1 12 0v2M12 6a4 4 0 1 1-8 0 4 4 0 1 1 8 0M15 10l2 2 5-6',
})
function notify(text) {
  clearTimeout(noticeTimer)
  const el = $('#notice')
  el.textContent = text
  el.hidden = false
  noticeTimer = setTimeout(() => (el.hidden = true), 4000)
}
function fail(err) {
  const msg =
    {
      23505: t('Bu nom yoki yozuv allaqachon mavjud.', 'Already in use or submitted.', 'Уже существует.'),
      invalid_credentials: t(
        'Login yoki parol xato.',
        'Invalid username, email or password.',
        'Неверный логин или пароль.',
      ),
      email_not_confirmed: t(
        'Avval emailingizni tasdiqlang.',
        'Confirm your email first.',
        'Сначала подтвердите почту.',
      ),
      DM_DISABLED: t('Bu suhbat bloklangan.', 'This chat is blocked.', 'Чат заблокирован.'),
      SUPPORT_LIMIT: t('Bir soatda 5 tagacha murojaat yuborish mumkin.', 'Limit of 5 requests per hour.', 'Не более 5 обращений в час.'),
      SLOW_DOWN: t('Bir daqiqa kuting.', 'Wait a minute.', 'Подождите минуту.'),
    }[err.code === 'P0001' ? err.message : err.code] ||
    err.message ||
    String(err)
  if (panel.open && $('#panel .warn')) $('#panel .warn').textContent = msg
  else notify(msg)
}
function clearPreview() {
  if (previewURL) URL.revokeObjectURL(previewURL)
  previewURL = null
}
function show(title, content = '', wide = false) {
  clearPreview()
  chatId = null
  panel.className = wide ? 'wide' : ''
  panel.innerHTML = stack(title, content)
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
  return ++modalSeq
}
panel.onclose = () => {
  if (panel.open) return
  modalSeq++
  chatId = null
  clearPreview()
  panel.innerHTML = ''
}
function bind(selector, fn) {
  const form = $(selector)
  form.onsubmit = async (e) => {
    e.preventDefault()
    const submit = form.querySelector('[type=submit]')
    if (submit.disabled) return
    const warn = $('#panel .warn')
    if (warn) warn.textContent = ''
    submit.disabled = true
    try {
      await fn(Object.fromEntries(new FormData(form)), form)
    } catch (err) {
      fail(err)
    } finally {
      submit.disabled = false
    }
  }
}
function requireUser() {
  if (user) return true
  auth()
  return false
}
const marks = {
  google:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.8 12.2c0-.7-.06-1.4-.18-2H12v3.86h5.5a4.7 4.7 0 0 1-2.04 3.1 6.2 6.2 0 0 1-3.46.98A6.12 6.12 0 1 1 12 5.9c1.6 0 3 .56 4.1 1.61l2.88-2.88A10.05 10.05 0 1 0 12 22c5.94 0 9.8-4.12 9.8-9.8Z"/></svg>',
  apple:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.1 1c.1 1.3-.5 2.6-1.3 3.5-.8.9-2 1.6-3.3 1.5-.1-1.2.4-2.5 1.3-3.4.8-.9 2.1-1.5 3.3-1.6ZM20.9 8.4c-3.4 2-3 6.7.5 8.1-.4 1.3-1.1 2.6-2.1 4-1 1.3-1.9 2.4-3.4 2.4-1.3 0-2-1-3.8-1-1.7 0-2.6 1-3.9 1-1.5 0-2.6-1.5-3.4-2.7C2 16.2 1.4 10.6 4.2 7.8c1.1-1.1 2.5-1.7 4-1.7 1.4 0 2.9 1.1 3.9 1.1s2.9-1.2 4.6-1.2c1.7 0 3.3.8 4.2 2.4Z"/></svg>',
  email:
    '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/></svg>',
}
let external = {}
async function methods() {
  const token = show(login(), '<div id="choices"></div>')
  panel.classList.add('sheet')
  const choices = () => {
    if (token !== modalSeq) return
    const option = (type, label) => {
      const off = type !== 'email' && !external[type]
      return (
        '<button type="button" class="provider" data-do="provider" data-id="' +
        type +
        '" ' +
        (off ? 'disabled' : '') +
        '>' +
        marks[type] +
        '<span>' +
        label +
        '</span>' +
        (off ? '<span class="later">' + t('Ulanmagan', 'Unavailable', 'Недоступно') + '</span>' : '') +
        '</button>'
      )
    }
    $('#choices').innerHTML =
      option('google', t('Google orqali kirish', 'Continue with Google', 'Войти через Google')) +
      option('apple', t('Apple orqali kirish', 'Continue with Apple', 'Войти через Apple')) +
      option('email', t('Email yoki username', 'Email or username', 'Почта или имя'))
  }
  choices()
  try {
    const r = await fetch(CLOUD_URL + '/auth/v1/settings', { headers: { apikey: CLOUD_KEY } })
    if (r.ok) {
      external = (await r.json()).external || {}
      choices()
    }
  } catch {}
}
async function provider(type) {
  if (type === 'email') return auth('credentials')
  if (['google', 'apple'].includes(type) && external[type]) {
    await read(db.auth.signInWithOAuth({ provider: type, options: { redirectTo: location.origin + '/' } }))
  }
}
const alias = (name) => 'nx-' + name.toLowerCase() + '@accounts.invalid'
async function signup(name, password) {
  const { data, error } = await db.functions.invoke('nexora-register', { body: { name, password } })
  if (error) {
    const result = await error.context?.json?.().catch(() => null)
    if (result?.code === 'taken') throw { code: '23505' }
    if (result?.code === 'slow') throw { code: 'SLOW_DOWN' }
    throw Error(
      t(
        'Akkaunt yaratilmadi. Nom va parolni tekshiring.',
        'Could not register. Check your username and password.',
        'Не удалось создать аккаунт. Проверьте имя и пароль.',
      ),
    )
  }
  if (data?.code !== 'created') throw Error('Signup unavailable')
  await read(db.auth.signInWithPassword({ email: alias(name), password }))
}
function auth(kind = 'login', email = '') {
  if (kind === 'login') return methods()
  const emailJoin = kind === 'emailJoin',
    register = kind === 'join' || emailJoin,
    reset = kind === 'reset',
    update = kind === 'update'
  const title = register
    ? join()
    : reset
      ? t('Parolni tiklash', 'Reset password', 'Сброс пароля')
      : update
        ? t('Yangi parol', 'New password', 'Новый пароль')
        : login()
  const fields = []
  if (emailJoin)
    fields.push('<label>Email<input required name="email" type="email" autocomplete="email"></label>')
  if (register)
    fields.push(
      '<label>' +
        t('Foydalanuvchi nomi', 'Username', 'Имя пользователя') +
        '<input required name="handle" autocapitalize="none" autocomplete="username" pattern="[a-zA-Z0-9_]{3,24}" placeholder="a–z, 0–9, _ · 3–24"></label>',
    )
  else if (!update)
    fields.push(
      '<label>' +
        (reset
          ? 'Email'
          : t('Email yoki foydalanuvchi nomi', 'Email or username', 'Почта или имя пользователя')) +
        '<input required type="' +
        (reset ? 'email' : 'text') +
        '" name="email" autocomplete="username" autocapitalize="none" spellcheck="false" value="' +
        esc(email) +
        '"></label>',
    )
  if (!reset)
    fields.push(
      '<label>' +
        t('Parol', 'Password', 'Пароль') +
        '<input required type="password" name="password" autocomplete="' +
        (register || update ? 'new-password' : 'current-password') +
        '" minlength="8" maxlength="72" placeholder="8–72"></label>',
    )
  if (register && !emailJoin)
    fields.push(
      '<p class="small">' +
        t(
          'Email shart emas. Parolingizni saqlang, uni email orqali tiklab bo‘lmaydi.',
          'No email needed. Save your password. Email recovery is unavailable for username accounts.',
          'Почта не требуется. Сохраните пароль, восстановить его по почте нельзя.',
        ) +
        '</p>',
    )
  if (emailJoin)
    fields.push(
      '<p class="small">' +
        t(
          'Hozircha tasdiqlash xati faqat loyiha jamoasiga yuboriladi.',
          'Confirmation emails are currently limited to project team members.',
          'Подтверждение по почте доступно только команде проекта.',
        ) +
        '</p>',
    )
  if (reset)
    fields.push(
      '<p class="small">' +
        t(
          'Faqat email bilan ochilgan hisoblar uchun.',
          'For email accounts only.',
          'Только для аккаунтов с почтой.',
        ) +
        '</p>',
    )
  show(
    title,
    '<form id="auth">' +
      fields.join('') +
      primary(title) +
      '</form><div class="tools" style="margin-top:14px">' +
      (update
        ? ''
        : btn(
            register || reset ? 'login' : 'join',
            register || reset ? login() : join(),
            '',
            'compact soft',
          )) +
      (register
        ? btn(emailJoin ? 'join' : 'emailJoin', emailJoin ? 'Username' : 'Email', '', 'compact')
        : '') +
      (kind === 'credentials'
        ? btn('reset', t('Parolni unutdingizmi?', 'Forgot password?', 'Забыли пароль?'), '', 'compact')
        : '') +
      '</div>',
  )
  panel.classList.add('sheet')
  bind('#auth', async (d) => {
    if (update) {
      await read(db.auth.updateUser({ password: d.password }))
      recovery = false
      panel.close()
      return start()
    }
    const id = (d.email || d.handle).trim().toLowerCase()
    if (reset) {
      await read(db.auth.resetPasswordForEmail(id, { redirectTo: location.origin + '/' }))
      return verify(id, false)
    }
    if (emailJoin) {
      const name = d.handle.toLowerCase()
      if ((await read(table('profiles').select('name').eq('name', name))).length) throw { code: '23505' }
      const result = await read(
        db.auth.signUp({
          email: id,
          password: d.password,
          options: { data: { handle: name }, emailRedirectTo: location.origin + '/' },
        }),
      )
      if (!result.session) return verify(id, true)
    } else if (register) await signup(id, d.password)
    else {
      try {
        await read(
          db.auth.signInWithPassword({ email: id.includes('@') ? id : alias(id), password: d.password }),
        )
      } catch (e) {
        if (e.code === 'email_not_confirmed') return verify(id, true)
        throw e
      }
    }
    panel.close()
    await start()
  })
}
function verify(email, resend) {
  show(
    t('Emailni tekshiring', 'Check your inbox', 'Проверьте почту'),
    '<p>' +
      t(
        'Xatdagi havolani oching. Spam papkasini ham tekshiring.',
        'Open the link in your email. Check spam too.',
        'Откройте ссылку из письма. Проверьте папку «Спам».',
      ) +
      '</p><div class="tools" style="margin-top:18px">' +
      btn('login', login(), '', 'primary') +
      (resend ? btn('resend', t('Qayta yuborish', 'Resend', 'Отправить снова'), email) : '') +
      '</div>',
  )
}
function chooseName() {
  show(
    t('Profil yaratish', 'Create profile', 'Создать профиль'),
    '<form id="nameform"><label>' +
      t('Bo‘sh nom tanlang', 'Choose an available name', 'Выберите свободное имя') +
      '<input name="name" required pattern="[a-zA-Z0-9_]{3,24}" placeholder="a–z, 0–9, _ · 3–24"></label>' +
      primary(save()) +
      '</form>' +
      btn('logout', t('Chiqish', 'Log out', 'Выйти')),
  )
  bind('#nameform', async (d) => {
    await read(table('profiles').insert({ name: d.name.toLowerCase() }))
    panel.close()
    await start()
  })
}
async function start() {
  let who = await getIdentity()
  if (who.pending) {
    const handle = who.pending.user_metadata?.handle
    if (typeof handle === 'string' && /^[a-z0-9_]{3,24}$/.test(handle)) {
      try {
        await read(table('profiles').insert({ name: handle }))
        who = await getIdentity()
      } catch (e) {
        if (e.code !== '23505') throw e
        who = await getIdentity()
      }
    }
    if (who.pending) return chooseName()
  }
  ;({ user, mod, subs, blocked } = who)
  saved = new Set(JSON.parse(store.getItem(saveID()) || '[]'))
  badges = [0, 0]
  people = []
  filter = 'all'
  chromeUI()
  await Promise.all([
    refresh(),
    getPeople().then((x) => {
      people = x
      sidebar()
    }),
    counts(),
  ])
  if (recovery && user) return auth('update')
  if (/^#post-\d+$/.test(location.hash)) await openPost(location.hash.slice(6))
}
function nav() {
  const link = (action, i, title, id = '', n = 0) =>
    btn(action, icon(i) + esc(title) + hot(n), id, filter === id ? 'active' : '')
  $('nav').innerHTML =
    link('filter', 'home', topicName('all'), 'all') +
    (user ? link('filter', 'following', topicName('following'), 'following') : '') +
    link('filter', 'save', topicName('saved'), 'saved') +
    link('members', 'people', members()) +
    (user
      ? link('inbox', 'chat', inbox(), '', badges[0]) + link('alerts', 'bell', bell(), '', badges[1])
      : '') +
    link('support','shield',contactTitle()) +
    (mod ? link('admin', 'shield', t('Boshqaruv', 'Moderation', 'Модерация')) : '') +
    '<small>' +
    t('Bo‘limlar', 'Topics', 'Темы') +
    '</small>' +
    topics
      .map((k) => btn('filter', '<span>#</span>' + topicName(k), k, filter === k ? 'active' : ''))
      .join('') +
    '<div class="menu">' +
    link('theme', dark ? 'sun' : 'moon', t('Rang rejimi', 'Theme', 'Тема')) +
    '</div>'
}
function chromeUI() {
  document.documentElement.lang = language.toLowerCase()
  document.body.classList.toggle('dark', dark)
  $('#lang').value = language
  $('#theme').innerHTML = icon(dark ? 'sun' : 'moon')
  $('#theme').title = t('Rang rejimi', 'Theme', 'Тема')
  $('#lens').innerHTML = icon('search')
  $('#query').placeholder = t(
    'Post, mavzu yoki muallifni qidiring',
    'Search posts, topics or authors',
    'Поиск по постам, темам, авторам',
  )
  $('#create').innerHTML = icon('plus') + write()
  $('#create').title = write()
  if (!$('#access')) $('#create').insertAdjacentHTML('afterend', '<div id="access"></div>')
  $('#access').classList.toggle('guest', !user)
  document.body.classList.toggle('visitor', !user)
  $('#access').innerHTML = user
    ? btn('profile', avatar(user.name), user.id, 'plain', '@' + user.name)
    : btn('login', login(), '', 'compact') + btn('join', join(), '', 'active')
  const sort = $('#sort'),
    savedSort = sort.value
  sort.innerHTML = [
    ['created', t('Yangi', 'Latest', 'Новые')],
    ['score', t('Eng yuqori', 'Top', 'Лучшие')],
    ['comments', t('Ko‘p izohli', 'Most discussed', 'Обсуждаемые')],
  ]
    .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
    .join('')
  sort.value = savedSort || 'created'
  sort.title = t('Saralash', 'Sort', 'Сортировка')
  nav()
  sidebar()
  draw()
}
function sidebar() {
  $('aside').innerHTML =
    (people.length
      ? '<div><div class="row split"><h3>' +
        members() +
        '</h3></div>' +
        people
          .slice(0, 4)
          .map(
            (p) =>
              '<div class="suggestion">' +
              person(p.id, p.name) +
              btn('chat', icon('chat'), p.id, 'compact end', inbox()) +
              '</div>',
          )
          .join('') +
        '</div>'
      : '') +
    '<div class="shortcuts"><h3>' +
    t('Tezkor qidiruv', 'Quick search', 'Быстрый поиск') +
    '</h3>' +
    ['ESP32', 'PID', 'Git']
      .map((tag, i) =>
        btn(
          'search',
          '<b>0' + (i + 1) + '</b> #' + tag + '<span class="end">' + icon('arrow') + '</span>',
          tag,
        ),
      )
      .join('') +
    '</div>' +
    '<div class="tip"><h3>Nexora Forum</h3><p>' +
    t(
      'Loyihangizni ko‘rsating yoki savol bering. Yordam so‘raganda sxema, kod va sinov natijasini ham qo‘shing.',
      'Show a build or ask a question. Include a circuit, code or test results so others can help.',
      'Покажите проект или задайте вопрос. Приложите схему, код или результаты тестов.',
    ) +
    '</p></div><a class="link" href="https://github.com/madhamovv/nexora">GitHub ↗</a>'
}
function media(p) {
  if (!p.media) return ''
  const src = mediaLinks.get(p.media)?.url
  if (!src) return empty(t('Fayl topilmadi', 'File unavailable', 'Файл недоступен'))
  if (/\.(stl|3mf)$/.test(p.media)){
    const ext=p.media.split('.').pop()
    const url=new URL(src)
    url.searchParams.set('download','nexora.'+ext)
    return '<a class="link" rel="noopener noreferrer" href="'+esc(url.href)+'">'+ext.toUpperCase()+' · '+t('Modelni yuklab olish','Download model','Скачать модель')+' ↓</a>'
  }
  return /\.(mp4|webm)$/.test(p.media)
    ? `<video controls playsinline class="attachment" preload="metadata" src="${esc(src)}"></video>`
    : `<img loading="lazy" class="attachment" alt="${esc(p.title)}" src="${esc(src)}">`
}
function vote(p) {
  const arrow = (dir, k) =>
    btn(
      'vote',
      icon(k),
      p.id + ':' + (p.mine === dir ? 0 : dir),
      p.mine === dir ? 'active' : '',
      dir === 1 ? 'Upvote' : 'Downvote',
    )
  return '<div class="vote">' + arrow(1, 'up') + '<b>' + p.score + '</b>' + arrow(-1, 'down') + '</div>'
}
function postCard(p) {
  const marked = saved.has(String(p.id))
  const link = t('Havolani nusxalash', 'Copy link', 'Копировать ссылку')
  const author = p.tag
    ? '<span class="identity">' + avatar(p.author) + p.author + '</span>'
    : person(p.author_id, p.author)
  return `<article id="post-${p.id}">
 <div class="meta row">${author} · ${btn('filter', topicName(p.topic), p.topic, 'tag')}<span class="end">${p.tag ? '#' + p.tag : when(p.created)}</span>${p.tag ? '' : btn('options', icon('more'), p.id, 'compact', t('Amallar', 'Actions', 'Действия'))}</div>
 <h2>${p.tag ? esc(p.title) : btn('post', esc(p.title), p.id, 'plain posttitle')}</h2>
 <p>${esc(p.body.slice(0, 320))}${p.body.length > 320 ? '…' : ''}</p>
 ${p.id === 'g0' ? cover() : media(p)}
 ${p.tag ? '<details><summary>' + t('Davomini o‘qish', 'Read more', 'Читать дальше') + '</summary><div class="full">' + esc(p.full) + '</div></details>' : p.body.length > 320 ? btn('post', t('Davomi', 'Read more', 'Читать далее'), p.id, 'compact soft') : ''}
 <footer>${p.tag ? btn('discuss', icon('chat') + t('Muhokama boshlash', 'Discuss', 'Обсудить'), p.id) : vote(p) + btn('post', icon('chat') + p.comments, p.id, '', t('Izohlar', 'Comments', 'Комментарии')) + btn('share', icon('link'), p.id, '', link)}
 ${btn('save', icon('save') + '<span class="txt">' + (marked ? topicName('saved') : save()) + '</span>', p.id, marked ? 'end active' : 'end', save())}</footer></article>`
}
function draw() {
  $('h1').textContent = filter === 'all' ? t('Muhokamalar', 'Discussions', 'Обсуждения') : topicName(filter)
  const q = $('#query').value.trim().toLowerCase().replace(/^#/, '')
  const lab = guides().filter(
    (p) =>
      (filter === 'all' || filter === p.topic || (filter === 'saved' && saved.has(p.id))) &&
      [p.title, p.body, p.topic, p.author, p.tag, p.full].join(' ').toLowerCase().includes(q),
  )
  $('#feed').innerHTML =
    [...records, ...lab].map(postCard).join('') ||
    empty(t('Bu yerda hali post yo‘q.', 'No posts here yet.', 'Здесь пока нет постов.')) +
      btn('compose', write(), '', 'soft end')
  $('#status').innerHTML =
    '<div class="row center">' +
    (more ? btn('more', t('Yana yuklash', 'Load more', 'Загрузить ещё'), '', 'soft') : '') +
    btn('refresh', icon('refresh') + t('Yangilash', 'Refresh', 'Обновить')) +
    '</div>'
}
async function refresh(append = false) {
  const order = ++feedSeq,
    target = append ? page + 1 : 0
  $('#status').textContent = loading()
  try {
    const list = await loadFeed(target)
    if (order !== feedSeq) return
    page = target
    more = list.length === 24
    records = append ? [...new Map([...records, ...list].map((p) => [p.id, p])).values()] : list
    draw()
  } catch (e) {
    if (order === feedSeq) {
      draw()
      fail(e)
    }
  }
}
function selectFilter(id, q = '') {
  if (panel.open) panel.close()
  filter = id
  $('#query').value = q
  records = []
  more = false
  nav()
  draw()
  window.scrollTo(0, 0)
  return refresh()
}
function compose(p = {}) {
  if (!requireUser()) return
  const editing = p.id && !p.tag
  const topic = p.topic || (topics.includes(filter) ? filter : topics[0])
  show(
    editing ? edit() : write(),
    `<form id="compose">
 <select aria-label="${t('Bo‘lim', 'Topic', 'Тема')}" name="topic">${topics.map((k) => '<option ' + (topic === k ? 'selected' : '') + ' value="' + k + '">' + topicName(k) + '</option>').join('')}</select>
 <input required name="title" maxlength="100" placeholder="${t('Sarlavha', 'Title', 'Заголовок')}" value="${esc(p.title)}">
 <textarea required name="body" maxlength="2000" rows="6" placeholder="${t('Loyiha yoki savolingiz haqida yozing', 'Describe your project or question', 'Опишите проект или вопрос')}">${editing ? esc(p.body) : ''}</textarea>
 ${editing ? media(p) : '<label>' + mediaHint() + '<input type="file" name="file" accept="' + Object.keys(mediaTypes).concat('.stl','.3mf').join(',') + '"></label><div id="preview"></div>'}
 <p class="small">${t('Post va biriktirilgan fayl hammaga ko‘rinadi.', 'Your post and attachment will be public.', 'Пост и вложение будут видны всем.')}</p>
 ${primary(editing ? save() : t('E’lon qilish', 'Publish', 'Опубликовать'))}</form>`,
    true,
  )
  if (!editing)
    $('#compose input[type=file]').onchange = (e) => {
      clearPreview()
      const file = e.target.files[0],
        box = $('#preview')
      box.replaceChildren()
      $('#panel .warn').textContent = ''
      if (!file) return
      if (file.size > 20971520 || !format(file)) {
        e.target.value = ''
        return fail(Error(mediaHint()))
      }
      if(['stl','3mf'].includes(format(file))){
        box.textContent=file.name+' · '+t('Faqat geometriya saqlanadi','Only geometry is kept','Сохраняется только геометрия')
        box.append(btn('clearFile',del(),'','compact danger'))
        return
      }
      previewURL = URL.createObjectURL(file)
      const el = document.createElement(file.type.startsWith('video/') ? 'video' : 'img')
      el.className = 'attachment preview'
      el.src = previewURL
      el.controls = true
      box.append(el, btn('clearFile', del(), '', 'compact danger'))
    }
  bind('#compose', async (d) => {
    const post = { title: d.title.trim(), body: d.body.trim(), topic: d.topic }
    if (!post.title || !post.body)
      throw Error(t('Matn kiriting', 'Enter a title and description', 'Введите заголовок и текст'))
    if (editing) await read(table('posts').update(post).eq('id', p.id).select().single())
    else {
      if (d.file?.size) post.media = await upload(d.file)
      try {
        await read(table('posts').insert(post))
      } catch (e) {
        if (post.media && e.code) await files.remove([post.media])
        throw e
      }
    }
    panel.close()
    $('#sort').value = 'created'
    await selectFilter('all')
  })
}
function options(p) {
  const mine = p.author_id === user?.id
  show(
    p.title,
    '<div class="stack">' +
      btn('share', icon('link') + t('Havolani nusxalash', 'Copy link', 'Копировать ссылку'), p.id) +
      (mine ? btn('edit', edit(), p.id) : btn('report', reportLabel(), 'post:' + p.id)) +
      (mine || mod ? btn('delete', del(), 'post:' + p.id, 'danger') : '') +
      '</div>',
  )
}
async function openPost(id) {
  const token = show(t('Muhokama', 'Discussion', 'Обсуждение'), loading(), true)
  const [p, comments] = await Promise.all([
    read(table('timeline').select().eq('id', id).maybeSingle()),
    read(table('comments').select('*,profiles(name)').eq('post', id).order('id')),
  ])
  if (token !== modalSeq) return
  if (!p) return show('Nexora', empty(t('Post topilmadi', 'Post not found', 'Пост не найден')))
  await signMedia([p])
  if (token !== modalSeq) return
  show(
    p.title,
    `<div class="row split">${person(p.author_id, p.author)}<span class="subtle small">${when(p.created)}</span></div><div class="full">${esc(p.body)}</div>${media(p)}
 <h3 style="margin:20px 0 10px">${t('Izohlar', 'Comments', 'Комментарии')} · ${comments.length}</h3>
 ${comments
   .map(
     (
       c,
     ) => `<div class="entry"><div class="row split">${person(c.author_id, c.profiles.name)}<span class="small subtle">${when(c.created)}</span></div><p>${esc(c.body)}</p>
 <div class="tools">${user?.id === c.author_id ? btn('editComment', edit(), c.id + ':' + id) : btn('report', reportLabel(), 'reply:' + c.id)}
 ${mod || user?.id === c.author_id ? btn('delete', del(), 'reply:' + c.id + ':' + id, 'danger') : ''}</div></div>`,
   )
   .join('')}
 ${user ? '<form id="reply" class="reply"><textarea name="body" rows="2" required maxlength="2000" placeholder="' + t('Izoh yozing', 'Add a comment', 'Напишите комментарий') + '"></textarea><button type="submit" class="primary">' + send() + '</button></form>' : btn('login', login(), '', 'primary')}`,
    true,
  )
  if (user)
    bind('#reply', async (d) => {
      if (!d.body.trim()) return
      await read(table('comments').insert({ post: Number(id), body: d.body.trim() }))
      await Promise.all([openPost(id), refresh()])
      panel.scrollTop = panel.scrollHeight
    })
}
async function editReply(key) {
  const [id, post] = key.split(':')
  const c = await read(table('comments').select('body').eq('id', id).single())
  show(
    edit(),
    '<form id="editReply"><textarea required maxlength="2000" name="body">' +
      esc(c.body) +
      '</textarea>' +
      primary(save()) +
      '</form>',
  )
  bind('#editReply', async (d) => {
    await read(table('comments').update({ body: d.body.trim() }).eq('id', id).select().single())
    await openPost(post)
  })
}
function reportDialog(key) {
  if (!requireUser()) return
  const [field, id] = key.split(':')
  show(
    reportLabel(),
    '<form id="report"><textarea required name="reason" maxlength="500" placeholder="' +
      t('Sababini yozing', 'Describe the problem', 'Укажите причину') +
      '"></textarea>' +
      primary(send()) +
      '</form>',
  )
  bind('#report', async (d) => {
    await read(table('reports').insert({ [field]: Number(id), reason: d.reason.trim() }))
    panel.close()
    notify(t('Shikoyat saqlandi', 'Report received', 'Жалоба принята'))
  })
}
const contactTitle = () => mod ? t('Murojaatlar','Support inbox','Обращения') : t('Admin bilan bog‘lanish','Contact admin','Связаться с админом')
async function support(offset = 0) {
  if (!requireUser()) return
  offset = Number(offset) || 0
  const token = show(contactTitle(), loading())
  const [status, rows] = await Promise.all([
    read(table('support_status').select().single()),
    read(table('support_requests').select('id,body,answer,created,profiles(name)')
      .order('created',{ascending:false}).order('id',{ascending:false}).range(offset,offset+10)),
  ])
  if (token !== modalSeq) return
  const send = t('Yuborish','Send','Отправить')
  const reply = t('Admin javobi','Admin reply','Ответ администратора')
  const form = (id,label) => '<form id="ticket'+id+'"><label>'+label+
    '<textarea required name="body" maxlength="1500" rows="3"></textarea></label>'+primary(send)+'</form>'
  const intro = mod ? '' : '<p class="subtle">'+t('Murojaatni faqat siz va adminlar ko‘radi. Parol yoki tasdiqlash kodini yozmang.',
    'Only you and admins can view this request. Never share passwords or codes.',
    'Обращение видите только вы и администраторы. Не указывайте пароль или коды.')+'</p>'+
    (status.staffed?'':'<p><strong>'+t('Hali admin tayinlanmagan. Xabaringiz saqlanadi, javobni admin tayinlangach shu yerda ko‘rasiz.',
    'No admin is assigned yet. Your message will be saved. Check here for replies once an admin is assigned.',
    'Администратор пока не назначен. Сообщение сохранится, ответ появится здесь после назначения.')+'</strong></p>')+
    form('',t('Xabaringiz','Your message','Ваше сообщение'))
  show(contactTitle(),intro+rows.slice(0,10).map(r=>
    '<div class="entry"><div class="subtle small">#'+r.id+' · '+(mod?'@'+esc(r.profiles.name)+' · ':'')+when(r.created)+'</div><p>'+esc(r.body)+'</p>'+
    (r.answer?'<strong>'+reply+'</strong><p>'+esc(r.answer)+'</p>':mod?form(r.id,reply):'<small>'+t('Javob kutilmoqda','Awaiting reply','Ожидает ответа')+'</small>')+'</div>'
  ).join('')+(mod&&!rows.length?empty(t('Murojaatlar yo‘q','No requests','Нет обращений')):'')+
  '<div class="tools">'+(offset?btn('support','←',offset-10):'')+btn('support',t('Yangilash','Refresh','Обновить'),offset)+(rows.length>10?btn('support','→',offset+10):'')+'</div>')
  function handle(id) {
    bind('#ticket'+id,async ({body})=>{
      if(!body.trim()) throw Error(t('Xabar yozing','Enter a message','Введите сообщение'))
      const stamp=modalSeq
      const q=table('support_requests')
      await read((id?q.update({answer:body.trim()}).eq('id',id):q.insert({body:body.trim()})).select('id').single())
      if(stamp===modalSeq) await support()
      notify(t('Xabar saqlandi','Message saved','Сообщение сохранено'))
    })
  }
  if(!mod) handle('')
  else rows.slice(0,10).filter(r=>!r.answer).forEach(r=>handle(r.id))
}
async function admin() {
  if (!mod) return
  const token = show(t('Boshqaruv', 'Moderation', 'Модерация'), loading())
  const reports = await read(
    table('reports')
      .select('*,posts(title,body,media),comments(body,post)')
      .eq('resolved', false)
      .order('id', { ascending: false }),
  )
  if (token !== modalSeq) return
  show(
    t('Shikoyatlar', 'Reports', 'Жалобы') + ' · ' + reports.length,
    reports
      .map(
        (
          r,
        ) => `<div class="entry"><span class="subtle small">#${r.id} · ${when(r.created)}</span><p>${esc(r.reason)}</p><strong>${esc(r.posts?.title || r.comments?.body)}</strong><div class="tools">
 ${btn('post', t('Ko‘rish', 'Open', 'Открыть'), r.post || r.comments?.post, 'compact soft')}
 ${btn('resolve', t('Yopish', 'Dismiss', 'Закрыть'), r.id, 'compact')}
 ${btn('delete', del(), r.post ? 'post:' + r.post + ':admin' : 'reply:' + r.reply + ':admin', 'compact danger')}</div></div>`,
      )
      .join('') || empty(t('Yangi shikoyat yo‘q', 'Queue clear', 'Новых жалоб нет')),
  )
}
async function deleteContent(key) {
  const [kind, id, back] = key.split(':')
  if (!confirm(t('Butunlay o‘chirilsinmi?', 'Delete permanently?', 'Удалить навсегда?'))) return
  if (kind === 'post') await removePost(id)
  else await read(table('comments').delete().eq('id', id).select('id').single())
  if (back === 'admin') await admin()
  else if (back) await openPost(back)
  else panel.close()
  await refresh()
}
async function profile(id) {
  const token = show(t('Profil', 'Profile', 'Профиль'), loading())
  const [p, posts] = await Promise.all([
    read(table('profiles').select().eq('id', id).single()),
    read(
      table('posts')
        .select('id,title,created')
        .eq('author_id', id)
        .order('id', { ascending: false })
        .limit(30),
    ),
  ])
  if (token !== modalSeq) return
  const own = user?.id === id
  show(
    '@' + p.name,
    `<div class="row">${avatar(p.name, true)}<p class="panelbody">${esc(p.bio)}</p></div>
 ${
   own
     ? `<form id="bio"><label>Bio<textarea name="bio" maxlength="240">${esc(p.bio)}</textarea></label><div class="tools"><button class="primary" type="submit">${save()}</button>${btn('update', t('Parolni o‘zgartirish', 'Change password', 'Сменить пароль'))}${btn('support',contactTitle())}${btn('logout', t('Chiqish', 'Sign out', 'Выйти'), '', 'danger')}</div></form>`
     : `<div class="tools" style="margin-top:16px">${btn('follow', subs.includes(id) ? t('Obunani bekor qilish', 'Unfollow', 'Отписаться') : t('Obuna', 'Follow', 'Подписаться'), id, 'primary')}
 ${btn('chat', icon('chat') + inbox(), id, 'soft')}${user ? blockButton(id) : ''}</div>`
 }
 <h3 style="margin:20px 0 10px">${t('Oxirgi postlar', 'Recent posts', 'Последние посты')}</h3>
 ${posts.map((x) => btn('post', esc(x.title), x.id, 'tile')).join('') || empty(t('Hali post yo‘q', 'No posts yet', 'Пока нет постов'))}`,
  )
  if (own)
    bind('#bio', async (d) => {
      user = await read(table('profiles').update({ bio: d.bio.trim() }).eq('id', id).select().single())
      panel.close()
      notify(t('Saqlandi', 'Saved', 'Сохранено'))
      await refresh()
    })
}
async function follow(id) {
  if (!requireUser()) return
  if (subs.includes(id)) {
    await read(table('follows').delete().eq('fan', user.id).eq('target', id))
    subs = subs.filter((k) => k !== id)
  } else {
    await read(table('follows').insert({ target: id }))
    subs.push(id)
  }
  await profile(id)
  if (filter === 'following') await refresh()
}
function blockButton(id) {
  return btn(
    'block',
    blocked.includes(id)
      ? t('Blokdan chiqarish', 'Unblock', 'Разблокировать')
      : t('Xabarlarni bloklash', 'Block messages', 'Заблокировать чат'),
    id,
    'danger compact',
  )
}
async function block(id) {
  if (blocked.includes(id)) {
    await read(table('blocks').delete().eq('blocker', user.id).eq('target', id))
    blocked = blocked.filter((k) => k !== id)
  } else {
    await read(table('blocks').insert({ target: id }))
    blocked.push(id)
  }
  await profile(id)
}
function directory() {
  const token = show(
    members(),
    '<input type="search" id="findPeople" autocomplete="off" placeholder="' +
      t('Foydalanuvchi nomi', 'Username', 'Имя пользователя') +
      '"><div id="people"></div>',
  )
  let n = 0,
    timer
  async function search() {
    if (token !== modalSeq) return
    const seq = ++n
    const matches = await getPeople($('#findPeople').value)
    if (token !== modalSeq || seq !== n) return
    $('#people').innerHTML =
      matches
        .map(
          (p) =>
            '<div class="entry row split">' +
            person(p.id, p.name) +
            btn('chat', icon('chat'), p.id, 'soft compact', inbox()) +
            '</div>',
        )
        .join('') || empty(t('A’zo topilmadi', 'No members found', 'Участники не найдены'))
  }
  $('#findPeople').oninput = () => {
    clearTimeout(timer)
    timer = setTimeout(() => search().catch(fail), 250)
  }
  return search()
}
async function counts() {
  if (!user) return
  const id = user.id
  const values = await Promise.all(
    ['messages', 'alerts'].map((k) => total(countRows(k).eq('recipient', id).eq('seen', false))),
  )
  if (user?.id !== id) return
  if (badges.join() !== values.join()) {
    badges = values
    nav()
  }
}
async function messages() {
  if (!requireUser()) return
  const token = show(inbox(), loading())
  const rows = await read(table('inbox').select().order('id', { ascending: false }))
  if (token !== modalSeq) return
  show(
    inbox(),
    btn('members', icon('plus') + t('Yangi suhbat', 'New conversation', 'Новый чат'), '', 'soft') +
      (rows
        .map((r) =>
          btn(
            'chat',
            avatar(r.name) +
              '<span>@' +
              esc(r.name) +
              '<span class="subtle ellipsis">' +
              esc(r.body.slice(0, 90)) +
              '</span></span>' +
              hot(r.unread),
            r.peer,
            'tile ' + (r.unread ? 'unread' : ''),
          ),
        )
        .join('') ||
        empty(
          t(
            'Suhbatni boshlash uchun a’zoni tanlang.',
            'Choose a member to start a conversation.',
            'Выберите участника для начала беседы.',
          ),
        )),
  )
}
async function chat(id) {
  if (!requireUser()) return
  if (id === user.id) return profile(id)
  const token = show(inbox(), loading())
  const p = await read(table('profiles').select('id,name').eq('id', id).single())
  if (token !== modalSeq) return
  show(
    '@' + p.name,
    `<div class="row split" style="margin-bottom:12px">${btn('inbox', '← ' + inbox(), '', 'compact')}${blockButton(id)}</div>
 <div class="thread" role="log" aria-live="polite"></div>
 ${blocked.includes(id) ? empty(t('Suhbat bloklangan', 'Chat blocked', 'Чат заблокирован')) : `<form id="dm" class="reply"><textarea rows="2" required name="body" maxlength="1800" placeholder="${t('Xabar yozing', 'Message', 'Сообщение')}"></textarea><button class="primary" type="submit">${send()}</button></form>`}`,
  )
  chatId = id
  chatRows = []
  chatMore = false
  if ($('#dm')) {
    bind('#dm', async (d, f) => {
      const body = d.body.trim()
      if (!body) return
      await read(table('messages').insert({ recipient: id, body }))
      if (f.elements.body.value === d.body) f.reset()
      await loadChat()
    })
    $('#dm textarea').onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault()
        $('#dm').requestSubmit()
      }
    }
  }
  await loadChat()
}
let chatRows = [],
  chatMore = false,
  chatSeq = 0
async function loadChat(older = false) {
  const id = chatId,
    token = ++chatSeq
  if (!id || !user) return
  const self = user.id
  let q = table('messages')
    .select()
    .or(
      'and(sender.eq.' +
        id +
        ',recipient.eq.' +
        self +
        '),and(sender.eq.' +
        self +
        ',recipient.eq.' +
        id +
        ')',
    )
  if (older && chatRows.length) q = q.lt('id', chatRows[0].id)
  const rows = await read(q.order('id', { ascending: false }).limit(60))
  if (token !== chatSeq || chatId !== id || !panel.open || user?.id !== self) return
  const box = $('.thread')
  const scroll = box.scrollTop,
    height = box.scrollHeight
  const pin = !chatRows.length || height - scroll - box.clientHeight < 55
  if (older || !chatRows.length) chatMore = rows.length === 60
  chatRows = [...new Map([...chatRows, ...rows].map((r) => [r.id, r])).values()].sort((a, b) => a.id - b.id)
  const html =
    (chatMore ? btn('older', t('Avvalgi xabarlar', 'Earlier messages', 'Ранее'), '', 'compact soft') : '') +
    (chatRows
      .map(
        (m) =>
          `<div class="bubble ${m.sender === self ? 'mine' : ''}">${esc(m.body)}<span class="time">${when(m.created)} ${m.sender === self ? (m.seen ? '✓✓' : '✓') : ''}</span></div>`,
      )
      .join('') || empty(t('Birinchi xabarni yozing', 'Send the first message', 'Напишите первое сообщение')))
  if (
    box.dataset.rendered !== String(chatRows.length) + '/' + chatRows.filter((r) => r.seen).length ||
    !chatRows.length
  ) {
    box.innerHTML = html
    box.dataset.rendered = String(chatRows.length) + '/' + chatRows.filter((r) => r.seen).length
    box.scrollTop = older ? scroll + box.scrollHeight - height : pin ? box.scrollHeight : scroll
  }
  const unread = rows.filter((r) => r.recipient === self && !r.seen).map((r) => r.id)
  if (unread.length && !document.hidden) {
    await read(table('messages').update({ seen: true }).in('id', unread).eq('recipient', self))
    await counts()
  }
}
async function alerts() {
  if (!requireUser()) return
  const token = show(bell(), loading())
  const rows = await read(
    table('alerts')
      .select('*,profiles!alerts_actor_fkey(name),posts(title)')
      .order('id', { ascending: false })
      .limit(80),
  )
  if (token !== modalSeq) return
  const verbs = {
    comment: t('izoh yozdi', 'commented', 'оставил комментарий'),
    vote: t('ovoz berdi', 'upvoted', 'проголосовал'),
    follow: t('sizga obuna bo‘ldi', 'followed you', 'подписался на вас'),
  }
  show(
    bell(),
    (rows.some((r) => !r.seen)
      ? btn(
          'readAll',
          t('Barchasini o‘qilgan deb belgilash', 'Mark all as read', 'Прочитать все'),
          '',
          'soft compact',
        )
      : '') +
      (rows
        .map((r) =>
          btn(
            'alert',
            avatar(r.profiles.name) +
              '<span>@' +
              esc(r.profiles.name) +
              ' ' +
              verbs[r.kind] +
              '<span class="subtle">' +
              esc(r.posts?.title || '') +
              ' · ' +
              when(r.created) +
              '</span></span>',
            r.id + ':' + (r.post || '') + ':' + r.actor,
            'tile ' + (r.seen ? '' : 'unread'),
          ),
        )
        .join('') || empty(t('Bildirishnomalar yo‘q', 'No notifications', 'Нет уведомлений'))),
  )
}
const handlers = {
  close: () => panel.close(),
  login: () => auth(),
  join: () => auth('join'),
  emailJoin: () => auth('emailJoin'),
  provider,
  update: () => auth('update'),
  reset: () => auth('reset', $('#auth input')?.value.includes('@') ? $('#auth input').value : ''),
  async resend(email) {
    await read(db.auth.resend({ type: 'signup', email, options: { emailRedirectTo: location.origin + '/' } }))
    $('#panel .warn').textContent = t('Xat yuborildi', 'Email sent', 'Письмо отправлено')
  },
  async logout() {
    await read(db.auth.signOut({ scope: 'local' }))
    location.replace(location.pathname)
    location.reload()
  },
  filter: (id) => selectFilter(id),
  search: (key) => selectFilter('all', key),
  theme: () => {
    dark = !dark
    store.nexTheme = dark ? 'dark' : 'light'
    chromeUI()
  },
  refresh: () => Promise.all([refresh(), counts()]),
  more: () => refresh(true),
  members: directory,
  profile,
  follow,
  chat,
  inbox: messages,
  alerts,
  support,
  admin,
  block,
  older: () => loadChat(true),
  async alert(key) {
    const [id, post, actor] = key.split(':')
    await read(table('alerts').update({ seen: true }).eq('id', id))
    await Promise.all([counts(), post ? openPost(post) : profile(actor)])
  },
  async readAll() {
    await read(table('alerts').update({ seen: true }).eq('recipient', user.id).eq('seen', false))
    await Promise.all([counts(), alerts()])
  },
  async resolve(id) {
    await read(table('reports').update({ resolved: true }).eq('id', id).select().single())
    await admin()
  },
  post: openPost,
  editComment: editReply,
  delete: deleteContent,
  report: reportDialog,
  options: (id) => options(records.find((p) => String(p.id) === id)),
  edit: (id) => compose(records.find((p) => String(p.id) === id)),
  compose: () => compose(),
  discuss: (id) => compose(guides().find((p) => p.id === id)),
  clearFile() {
    clearPreview()
    $('#preview').replaceChildren()
    $('#compose input[type=file]').value = ''
  },
  async share(id) {
    await navigator.clipboard.writeText(location.origin + '/#post-' + id)
    panel.close()
    notify(t('Havola nusxalandi', 'Link copied', 'Ссылка скопирована'))
  },
  save(id) {
    saved.has(id) ? saved.delete(id) : saved.add(id)
    store.setItem(saveID(), JSON.stringify([...saved]))
    if (filter === 'saved') return refresh()
    draw()
  },
  async vote(value) {
    if (!requireUser()) return
    const [id, dir] = value.split(':').map(Number)
    await read(
      dir
        ? table('votes').upsert({ post: id, author_id: user.id, value: dir })
        : table('votes').delete().eq('post', id).eq('author_id', user.id),
    )
    const p = records.find((r) => r.id === id)
    if (p) {
      p.score += dir - (p.mine || 0)
      p.mine = dir
      const el = $('#post-' + id + ' .vote')
      if (el) el.outerHTML = vote(p)
    }
  },
}
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-do]')
  if (!button || button.disabled) return
  button.disabled = true
  try {
    await handlers[button.dataset.do](button.dataset.id)
  } catch (e) {
    fail(e)
  } finally {
    button.disabled = false
  }
})
$('#create').onclick = () => compose()
$('#theme').onclick = handlers.theme
$('#lang').onchange = (e) => {
  language = store.nexLang = e.target.value
  chromeUI()
}
$('#query').oninput = () => {
  clearTimeout(queryTimer)
  queryTimer = setTimeout(() => refresh(), 300)
}
$('#sort').onchange = () => refresh()
let tick = 0,
  polling = false
setInterval(async () => {
  if (document.hidden || !user || polling) return
  polling = true
  try {
    if (chatId) await loadChat()
    if (++tick % 4 === 0) await counts()
  } catch (e) {
    console.warn('Refresh failed', e.code)
  } finally {
    polling = false
  }
}, 5000)
window.addEventListener('hashchange', () => {
  if (/^#post-\d+$/.test(location.hash)) openPost(location.hash.slice(6)).catch(fail)
})
db.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') {
    recovery = true
    if (user) setTimeout(() => auth('update'), 0)
  }
  if ((event === 'SIGNED_OUT' && user) || (event === 'SIGNED_IN' && user && session.user.id !== user.id)) {
    panel.close()
    location.reload()
  }
})
chromeUI()
start().catch(fail)
