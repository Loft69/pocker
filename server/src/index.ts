import express from 'express'
import cookieParser from 'cookie-parser'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import path from 'path'
import fs from 'fs'
import { PrismaClient } from '@prisma/client'

type R = any
const db = new PrismaClient(), app = express(), SECRET = process.env.JWT_SECRET || 'change-me'
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) throw new Error('Задайте JWT_SECRET в server/.env')
app.use(express.json(), cookieParser())
app.use((req: R, _res: R, next: R) => { req.body ??= {}; next() })

// шаблон блайндов клуба: хранится в БД (таблица Timer), а не в коде
const CLUB = ([[100, 200], [200, 400], [300, 600], [400, 800], [500, 1000], 0, [1000, 2000], [2000, 4000], [3000, 6000], [4000, 8000], [5000, 10000], 0, [10000, 15000], [15000, 20000], [20000, 30000], [30000, 40000], [40000, 50000]] as any[])
  .map(x => x ? { sb: x[0], bb: x[1], min: 10 } : { brk: true, min: 5 })
const pub = (u: R) => ({ id: u.id, login: u.login, nick: u.nick, role: u.role, rating: u.rating })
const audit = (userId: number, action: string, details = '') => db.audit.create({ data: { userId, action, details } })
const sign = (res: R, u: R) => res.cookie('t', jwt.sign({ id: u.id }, SECRET, { expiresIn: '7d' }), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 6048e5 })
const need = (admin = false) => (req: R, res: R, next: R) =>
  !req.user ? res.status(401).json({ error: 'Войдите в аккаунт' }) : admin && req.user.role !== 'admin' ? res.status(403).json({ error: 'Нет доступа' }) : next()

app.use(async (req: R, _res: R, next: R) => {
  try { const { id } = jwt.verify(req.cookies.t, SECRET) as R; const u = await db.user.findUnique({ where: { id } }); if (u && !u.blocked) req.user = u } catch {}
  next()
})

// ---------- авторизация ----------
app.post('/api/auth/register', async (req: R, res: R) => {
  const { login, email, password, agree } = req.body, fn = String(req.body.firstName || '').trim(), ln = String(req.body.lastName || '').trim()
  if (!agree) return res.status(400).json({ error: 'Нужно согласие с регламентом клуба' })
  if (!fn || !ln || !login || !email || String(password || '').length < 8) return res.status(400).json({ error: 'Заполните имя, фамилию, логин, email и пароль от 8 символов' })
  try {
    const u = await db.user.create({ data: { login: String(login).trim(), email: String(email).trim(), passHash: await bcrypt.hash(String(password), 10), firstName: fn, lastName: ln, nick: `${fn} ${ln}` } })
    sign(res, u); res.json(pub(u))
  } catch { res.status(409).json({ error: 'Логин или email уже заняты' }) }
})
app.post('/api/auth/login', async (req: R, res: R) => {
  const u = await db.user.findUnique({ where: { login: String(req.body.login) } })
  if (u?.lockUntil && u.lockUntil > new Date()) return res.status(429).json({ error: 'Слишком много попыток. Подождите 15 минут' })
  if (u?.blocked) return res.status(403).json({ error: 'Аккаунт заблокирован' })
  if (!u || !(await bcrypt.compare(String(req.body.password), u.passHash))) {
    if (u) { const f = u.fails + 1; await db.user.update({ where: { id: u.id }, data: f >= 5 ? { fails: 0, lockUntil: new Date(Date.now() + 9e5) } : { fails: f } }) }
    return res.status(401).json({ error: 'Неверный логин или пароль' })
  }
  await db.user.update({ where: { id: u.id }, data: { fails: 0, lockUntil: null } })
  sign(res, u); res.json(pub(u))
})
app.get('/api/auth/me', (req: R, res: R) => res.json(req.user ? { ...pub(req.user), email: req.user.email, firstName: req.user.firstName, lastName: req.user.lastName } : null))
app.post('/api/auth/logout', (_q: R, res: R) => { res.clearCookie('t'); res.json({ ok: 1 }) })

// ---------- профиль ----------
app.post('/api/me', need(), async (req: R, res: R) => {
  const fn = String(req.body.firstName || '').trim(), ln = String(req.body.lastName || '').trim(), email = String(req.body.email || '').trim()
  if (!fn || !ln || !email.includes('@')) return res.status(400).json({ error: 'Укажите имя, фамилию и email' })
  try {
    const u = await db.user.update({ where: { id: req.user.id }, data: { firstName: fn, lastName: ln, email, nick: `${fn} ${ln}` } })
    res.json({ ...pub(u), email: u.email, firstName: u.firstName, lastName: u.lastName })
  } catch { res.status(409).json({ error: 'Этот email уже занят' }) }
})
app.post('/api/me/password', need(), async (req: R, res: R) => {
  const pw = String(req.body.password || '')
  if (!(await bcrypt.compare(String(req.body.old || ''), req.user.passHash))) return res.status(400).json({ error: 'Текущий пароль указан неверно' })
  if (pw.length < 8) return res.status(400).json({ error: 'Новый пароль от 8 символов' })
  await db.user.update({ where: { id: req.user.id }, data: { passHash: await bcrypt.hash(pw, 10) } }); res.json({ ok: 1 })
})

// ---------- рейтинг ----------
app.get('/api/rating', async (_q: R, res: R) =>
  res.json((await db.user.findMany({ where: { role: 'player', blocked: false }, orderBy: { rating: 'desc' } })).map(pub)))
app.get('/api/me/log', need(), async (req: R, res: R) =>
  res.json(await db.ratingLog.findMany({ where: { userId: req.user.id }, orderBy: { id: 'desc' } })))

// ---------- админка: игроки ----------
app.get('/api/admin/users', need(true), async (_q: R, res: R) =>
  res.json(await db.user.findMany({ orderBy: { id: 'asc' }, select: { id: true, login: true, email: true, nick: true, role: true, blocked: true, rating: true } })))
app.post('/api/admin/users/:id/rating', need(true), async (req: R, res: R) => {
  const id = +req.params.id, v = Math.round(+req.body.value), reason = String(req.body.reason || '').trim()
  if (req.body.value === '' || req.body.value == null || !Number.isFinite(v) || Math.abs(v) > 1e9 || !reason) return res.status(400).json({ error: 'Укажите значение и причину изменения' })
  const u = await db.user.findUnique({ where: { id } }); if (!u) return res.sendStatus(404)
  await db.$transaction([
    db.user.update({ where: { id }, data: { rating: v } }),
    db.ratingLog.create({ data: { userId: id, oldV: u.rating, newV: v, reason, authorId: req.user.id } }),
  ])
  await audit(req.user.id, 'rating', `${u.login}: ${u.rating} -> ${v}. ${reason}`); res.json({ ok: 1 })
})
app.post('/api/admin/users/:id/block', need(true), async (req: R, res: R) => {
  await db.user.update({ where: { id: +req.params.id }, data: { blocked: !!req.body.blocked } })
  await audit(req.user.id, 'block', `${req.params.id}: ${!!req.body.blocked}`); res.json({ ok: 1 })
})
app.post('/api/admin/users/:id/password', need(true), async (req: R, res: R) => {
  if (String(req.body.password || '').length < 8) return res.status(400).json({ error: 'Пароль от 8 символов' })
  await db.user.update({ where: { id: +req.params.id }, data: { passHash: await bcrypt.hash(String(req.body.password), 10), fails: 0, lockUntil: null } })
  await audit(req.user.id, 'password', String(req.params.id)); res.json({ ok: 1 })
})

// ---------- турниры ----------
app.get('/api/tournaments', async (req: R, res: R) =>
  res.json(await db.tournament.findMany({ where: req.user?.role === 'admin' ? {} : { status: { not: 'draft' } }, orderBy: { startsAt: 'asc' }, include: { _count: { select: { entries: true } } } })))
app.get('/api/tournaments/:id', async (req: R, res: R) => {
  const t = await db.tournament.findUnique({ where: { id: +req.params.id }, include: { entries: { include: { user: true }, orderBy: { id: 'asc' } }, events: { orderBy: { id: 'desc' } }, tables: { orderBy: { id: 'asc' } } } })
  if (!t) return res.sendStatus(404)
  res.json({ ...t, events: req.user?.role === 'admin' ? t.events : [], entries: t.entries.map((e: R) => ({ ...e, user: pub(e.user) })) })
})
app.post('/api/admin/tournaments', need(true), async (req: R, res: R) => {
  const b = req.body; if (!b.title || !b.startsAt || isNaN(+new Date(b.startsAt))) return res.status(400).json({ error: 'Укажите название и дату' })
  const t = await db.tournament.create({ data: { title: String(b.title), startsAt: new Date(b.startsAt), stack: +b.stack || 25000, maxPlayers: +b.maxPlayers || 20 } })
  await audit(req.user.id, 'tournament', t.title); res.json(t)
})
app.post('/api/admin/tournaments/:id/status', need(true), async (req: R, res: R) => {
  const status = String(req.body.status)
  if (!['draft', 'registration', 'running', 'finished'].includes(status)) return res.sendStatus(400)
  await db.tournament.update({ where: { id: +req.params.id }, data: { status } })
  await audit(req.user.id, 'status', `${req.params.id}: ${status}`); res.json({ ok: 1 })
})
app.post('/api/tournaments/:id/register', need(), async (req: R, res: R) => {
  const id = +req.params.id, t = await db.tournament.findUnique({ where: { id }, include: { _count: { select: { entries: true } } } })
  if (!t) return res.sendStatus(404)
  const admin = req.user.role === 'admin', userId = admin && req.body.userId ? +req.body.userId : req.user.id
  if (!admin && t.status !== 'registration') return res.status(400).json({ error: 'Регистрация закрыта' })
  if (t._count.entries >= t.maxPlayers) return res.status(400).json({ error: 'Свободных мест нет' })
  try { await db.entry.create({ data: { tournamentId: id, userId } }); res.json({ ok: 1 }) }
  catch { res.status(409).json({ error: 'Игрок уже записан' }) }
})
// вылет, штраф, удаление со стола на 5 минут
app.post('/api/admin/tournaments/:id/event', need(true), async (req: R, res: R) => {
  const tournamentId = +req.params.id, { type, comment } = req.body, userId = +req.body.userId, amount = +req.body.amount || 0
  const e = await db.entry.findUnique({ where: { tournamentId_userId: { tournamentId, userId } } }); if (!e) return res.sendStatus(404)
  if (type === 'out') {
    if (e.place) return res.status(400).json({ error: 'Игрок уже выбыл' })
    const left = await db.entry.count({ where: { tournamentId, place: null } })
    await db.entry.update({ where: { id: e.id }, data: { place: left } })
    if (left === 2) {
      const w = await db.entry.findFirst({ where: { tournamentId, place: null } })
      if (w) { await db.entry.update({ where: { id: w.id }, data: { place: 1 } }); await db.tournament.update({ where: { id: tournamentId }, data: { status: 'finished' } }) }
    }
  } else if (type === 'penalty') {
    if (![500, 1000].includes(amount)) return res.status(400).json({ error: 'Штраф 500 или 1000' })
  } else if (type === 'timeout') {
    await db.entry.update({ where: { id: e.id }, data: { timeoutUntil: new Date(Date.now() + 3e5) } })
  } else return res.sendStatus(400)
  await db.event.create({ data: { tournamentId, userId, type, amount: type === 'penalty' ? amount : 0, comment: String(comment || '') } })
  res.json({ ok: 1 })
})

// ---------- Poker Timer Pro: у каждого турнира свой таймер, состояние хранится на сервере ----------
const lv = (t: R) => JSON.parse(t.levels) as any[]
async function getTimer(tournamentId: number) {
  let t: R = await db.gameTimer.findUnique({ where: { tournamentId } })
  if (!t) t = await db.gameTimer.create({ data: { tournamentId, levels: JSON.stringify(CLUB), leftMs: CLUB[0].min * 6e4 } })
  if (t.running) {
    const L = lv(t), now = Date.now(); let i = t.i, end = t.endsAt.getTime()
    while (now >= end && i < L.length - 1) { i++; end += L[i].min * 6e4 }
    if (i !== t.i) t = await db.gameTimer.update({ where: { id: t.id }, data: { i, endsAt: new Date(end) } })
    if (now >= end) t = await db.gameTimer.update({ where: { id: t.id }, data: { running: false, endsAt: null, leftMs: 0 } })
  }
  return t
}
const view = (t: R, title = '') => ({ tid: t.tournamentId, title, levels: lv(t), i: t.i, running: t.running, endsAt: t.endsAt?.getTime() ?? null, leftMs: t.leftMs, now: Date.now() })
// публичный: его открывают на телевизоре у стола
app.get('/api/tournaments/:id/timer', async (req: R, res: R) => {
  const tr = await db.tournament.findUnique({ where: { id: +req.params.id } }); if (!tr) return res.sendStatus(404)
  res.json(view(await getTimer(tr.id), tr.title))
})
// для плавающей панели таймеров в админке
app.get('/api/timers', need(true), async (_q: R, res: R) => {
  const ts = await db.tournament.findMany({ where: { status: { in: ['registration', 'running'] } }, orderBy: { startsAt: 'asc' } })
  res.json(await Promise.all(ts.map(async (t: R) => view(await getTimer(t.id), t.title))))
})
app.post('/api/admin/tournaments/:id/timer/:a', need(true), async (req: R, res: R) => {
  const a = req.params.a; if (!['start', 'pause', 'next', 'prev', 'reset', 'settings'].includes(a)) return res.sendStatus(400)
  const tr = await db.tournament.findUnique({ where: { id: +req.params.id } }); if (!tr) return res.sendStatus(404)
  const t = await getTimer(tr.id), L = lv(t), now = Date.now()
  const left = t.running ? Math.max(0, t.endsAt.getTime() - now) : t.leftMs
  const set = (i: number) => ({ i, leftMs: L[i].min * 6e4, endsAt: t.running ? new Date(now + L[i].min * 6e4) : null })
  let d: R = {}
  if (a === 'start' && !t.running) d = { running: true, endsAt: new Date(now + left) }
  else if (a === 'pause' && t.running) d = { running: false, leftMs: left, endsAt: null }
  else if (a === 'next' && t.i < L.length - 1) d = set(t.i + 1)
  else if (a === 'prev' && t.i > 0) d = set(t.i - 1)
  else if (a === 'reset') d = { i: 0, running: false, endsAt: null, leftMs: L[0].min * 6e4 }
  else if (a === 'settings') {
    const nl = req.body.levels
    const good = Array.isArray(nl) && nl.length > 0 && nl.length <= 60 && nl.every((x: R) => x && Number.isInteger(x.min) && x.min >= 1 && x.min <= 180 && (x.brk === true || (Number.isInteger(x.sb) && Number.isInteger(x.bb) && x.sb > 0 && x.bb > 0)))
    if (!good) return res.status(400).json({ error: 'Проверьте уровни: блайнды и минуты должны быть целыми числами' })
    const clean = nl.map((x: R) => x.brk ? { brk: true, min: x.min } : { sb: x.sb, bb: x.bb, min: x.min })
    d = { levels: JSON.stringify(clean), i: 0, running: false, endsAt: null, leftMs: clean[0].min * 6e4 }
    await audit(req.user.id, 'timer', `${tr.title}: ${clean.length} уровней`)
  }
  await db.gameTimer.update({ where: { id: t.id }, data: d })
  res.json(view(await getTimer(tr.id), tr.title))
})

// ---------- редактирование турнира из панели дилера ----------
app.post('/api/admin/tournaments/:id/update', need(true), async (req: R, res: R) => {
  const b = req.body, data: R = {}, bad = (error: string) => res.status(400).json({ error })
  if (b.title !== undefined) { if (!String(b.title).trim()) return bad('Укажите название'); data.title = String(b.title).trim() }
  if (b.startsAt !== undefined) { if (isNaN(+new Date(b.startsAt))) return bad('Неверная дата'); data.startsAt = new Date(b.startsAt) }
  if (b.stack !== undefined) { if (!(+b.stack > 0 && +b.stack <= 1e9)) return bad('Неверный стек'); data.stack = Math.round(+b.stack) }
  if (b.maxPlayers !== undefined) { if (!(+b.maxPlayers > 0 && +b.maxPlayers <= 200)) return bad('Неверное число игроков'); data.maxPlayers = Math.round(+b.maxPlayers) }
  if (b.status !== undefined) { if (!['draft', 'registration', 'running', 'finished'].includes(b.status)) return bad('Неверный статус'); data.status = b.status }
  await db.tournament.update({ where: { id: +req.params.id }, data })
  await audit(req.user.id, 'tournament', `${req.params.id}: ${Object.keys(data).join(', ')}`); res.json({ ok: 1 })
})

// ---------- столы и рассадка (до 10 игроков за столом) ----------
app.post('/api/admin/tournaments/:id/tables', need(true), async (req: R, res: R) => {
  const tournamentId = +req.params.id, n = await db.pokerTable.count({ where: { tournamentId } })
  const t = await db.pokerTable.create({ data: { tournamentId, name: String(req.body.name || '').trim() || `Стол ${n + 1}` } })
  await audit(req.user.id, 'table', `${tournamentId}: ${t.name}`); res.json(t)
})
app.post('/api/admin/tables/:id/delete', need(true), async (req: R, res: R) => {
  const id = +req.params.id
  await db.entry.updateMany({ where: { tableId: id }, data: { tableId: null } })
  await db.pokerTable.delete({ where: { id } }); res.json({ ok: 1 })
})
app.post('/api/admin/tournaments/:id/seat', need(true), async (req: R, res: R) => {
  const tournamentId = +req.params.id, userId = +req.body.userId, tableId = req.body.tableId ? +req.body.tableId : null
  const e = await db.entry.findUnique({ where: { tournamentId_userId: { tournamentId, userId } } }); if (!e) return res.sendStatus(404)
  if (e.place) return res.status(400).json({ error: 'Игрок уже выбыл' })
  if (tableId) {
    const t = await db.pokerTable.findUnique({ where: { id: tableId } }); if (!t || t.tournamentId !== tournamentId) return res.sendStatus(404)
    if ((await db.entry.count({ where: { tableId, place: null } })) >= 11) return res.status(400).json({ error: 'За столом уже 11 игроков' })
  }
  await db.entry.update({ where: { id: e.id }, data: { tableId } }); res.json({ ok: 1 })
})

// ---------- регламент (текст в таблице Setting, прежняя версия уходит в журнал действий) ----------
app.get('/api/rules', async (_q: R, res: R) =>
  res.json({ text: (await db.setting.findUnique({ where: { key: 'rules' } }))?.value || '' }))
app.post('/api/admin/rules', need(true), async (req: R, res: R) => {
  const text = String(req.body.text || '').slice(0, 15000), old = await db.setting.findUnique({ where: { key: 'rules' } })
  await db.setting.upsert({ where: { key: 'rules' }, update: { value: text }, create: { key: 'rules', value: text } })
  await audit(req.user.id, 'rules', old?.value || ''); res.json({ ok: 1 })
})

// ---------- место проведения ----------
const VK = ['name', 'address', 'desc', 'when', 'how', 'phone']
app.get('/api/venue', async (_q: R, res: R) => {
  const rows = await db.setting.findMany({ where: { key: { in: VK } } })
  res.json(Object.fromEntries(rows.map((r: R) => [r.key, r.value])))
})
app.post('/api/admin/venue', need(true), async (req: R, res: R) => {
  for (const key of VK) { const value = String(req.body[key] || '').trim(); await db.setting.upsert({ where: { key }, update: { value }, create: { key, value } }) }
  await audit(req.user.id, 'venue', String(req.body.address || '')); res.json({ ok: 1 })
})

// ---------- запуск ----------
const dist = path.resolve(__dirname, '../../web/dist')
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.use((_q: R, r: R) => r.sendFile(path.join(dist, 'index.html'))) }
app.use((e: R, _q: R, res: R, _n: R) => { console.error(e); res.status(500).json({ error: 'Ошибка сервера' }) })

async function seed() {
  // место проведения по умолчанию (дальше правится в админке)
  if (!(await db.setting.findUnique({ where: { key: 'address' } })))
    for (const [key, value] of Object.entries({ name: 'Малина', address: 'Стерлитамак, проспект Ленина, 28А/1', desc: 'Популярный 4-этажный ресторан, бар и ночной клуб. Европейская и паназиатская кухня, караоке-клуб, кальянная и ночной танцпол с диджеем.' }))
      await db.setting.upsert({ where: { key }, update: {}, create: { key, value } })
  const login = process.env.ADMIN_LOGIN || 'admin'
  if (!(await db.user.findUnique({ where: { login } })))
    await db.user.create({ data: { login, email: login + '@club.local', passHash: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin12345', 10), role: 'admin', nick: 'Админ' } })
}
seed().then(() => app.listen(3001, () => console.log('API: http://localhost:3001')))
