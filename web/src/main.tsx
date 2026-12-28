import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import './index.css'

const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const api = async (u: string, b?: any) => {
  const r = await fetch('/api' + u, { method: b === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: b === undefined ? undefined : JSON.stringify(b) })
  const d = await r.json().catch(() => null)
  if (!r.ok) throw new Error(d?.error || 'Ошибка')
  return d
}
const act = async (u: string, b: any = {}) => { try { await api(u, b); qc.invalidateQueries() } catch (e: any) { alert(e.message) } }
const useQ = (k: string, u: string, o: any = {}) => useQuery({ queryKey: [k], queryFn: () => api(u), ...o })
const useNow = (ms = 500) => { const [n, setN] = useState(Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t) }, [ms]); return n }
const mm = (s: number) => { s = Math.max(0, s); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') }
const num = (n: number) => n.toLocaleString('ru-RU')
const blind = (l: any) => l.brk ? 'Перерыв' : `${num(l.sb)}/${num(l.bb)}`
const beep = () => { try { const c = new AudioContext(), o = c.createOscillator(); o.connect(c.destination); o.frequency.value = 880; o.start(); o.stop(c.currentTime + .25) } catch {} }
const when = (d: string) => new Date(d).toLocaleString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const ST: any = { draft: 'Черновик', registration: 'Регистрация', running: 'Идёт', finished: 'Завершён' }

const NL = ({ to, children }: any) => <NavLink to={to} className={({ isActive }) => 'px-4 py-2 rounded-full font-bold ' + (isActive ? 'bg-white/20' : '')}>{children}</NavLink>

function Layout({ children }: any) {
  const { data: me } = useQ('me', '/auth/me'), nav = useNavigate()
  return <>
    <div className="bg" />
    <nav className="glass pill flex items-center gap-1 p-2 mx-3 mt-3 sm:mx-auto max-w-[1100px] sticky top-3 z-20">
      <Link to="/" className="mr-auto px-3 font-bold">♠<span className="hidden sm:inline"> Чек это проигрыш</span></Link>
      <NL to="/rating">Рейтинг</NL><NL to="/rules">Регламент</NL>
      {me?.role === 'admin' && <NL to="/admin">Админка</NL>}
      {me ? <><NL to="/me">Профиль</NL><button className="px-4 py-2" onClick={async () => { await api('/auth/logout', {}); qc.invalidateQueries(); nav('/') }}>Выйти</button></> : <NL to="/login">Войти</NL>}
    </nav>
    <main className="mx-auto max-w-[1100px] p-3 pb-16">{children}</main>
    {me?.role === 'admin' && <TimerDock />}
  </>
}
const Guard = ({ children }: any) => { const { data: me } = useQ('me', '/auth/me'); return me?.role === 'admin' ? children : <p className="p-6 text-white/60">{me === undefined ? '' : 'Нужен вход администратора.'}</p> }

function Home() {
  const { data = [] } = useQ('t', '/tournaments'), { data: me } = useQ('me', '/auth/me')
  const list = data.filter((t: any) => t.status !== 'finished')
  return <>
    <section className="py-12 grid md:grid-cols-2 items-center gap-8">
      <div>
        <h1 className="text-5xl md:text-6xl font-bold" style={{ fontFamily: 'Unbounded' }}>Чек это проигрыш</h1>
        <p className="mt-5 text-lg text-white/60 max-w-[46ch]">Покерный клуб в Стерлитамаке. Турниры по техасскому холдему, рейтинг сезона и финальный стол для лучшей десятки.</p>
        <div className="flex gap-3 flex-wrap mt-6">
          <Link to={me ? '/rating' : '/login'} className="btn p">{me ? 'Таблица рейтинга' : 'Зарегистрироваться'}</Link>
          <Link to="/rules" className="btn">Регламент клуба</Link>
        </div>
      </div>
      <div className="chip">♠</div>
    </section>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[['25 000', 'фишек в стартовом стеке'], ['2–3', 'турнира за один вечер'], ['2 месяца', 'длится сезон'], ['Топ-10', 'играют финальный стол']].map(([a, b]) => <div key={a} className="glass p-4">
      <div className="text-xl md:text-2xl font-bold text-orange-300" style={{ fontFamily: 'Unbounded' }}>{a}</div>
      <div className="text-white/60 mt-1">{b}</div>
    </div>)}</div>
    <h2 className="h2">Как проходит вечер</h2>
    <div className="grid md:grid-cols-4 gap-3">{[['Регистрация', 'Создайте аккаунт на сайте и запишитесь на ближайший турнир.'], ['Рассадка', 'Администратор рассаживает игроков по столам.'], ['Игра', 'Блайнды растут по таймеру, он стоит на экране у стола.'], ['Итоги', 'Место в турнире фиксируется, рейтинг обновляет администратор.']].map(([a, b], i) => <div key={a} className="glass p-5">
      <div className="text-orange-300 font-bold" style={{ fontFamily: 'Unbounded' }}>{i + 1}</div>
      <b className="block mt-2">{a}</b><p className="text-white/60 mt-1">{b}</p>
    </div>)}</div>
    <div className="grid md:grid-cols-2 gap-4 mt-10"><Top /><Venue /></div>
    <h2 className="h2">Ближайшие турниры</h2>
    <div className="glass overflow-hidden">
      {list.length ? list.map((t: any) => <div key={t.id} className="row">
        <div><b>{t.title}</b><div className="text-white/60">{when(t.startsAt)}</div></div>
        <div className="flex gap-3 items-center flex-wrap">
          <span className="text-white/60">{t._count.entries} из {t.maxPlayers}</span>
          <span className="px-3 rounded-full border border-orange-500/60 text-orange-300">{ST[t.status]}</span>
          {me?.role === 'player' && t.status === 'registration' && <button className="btn" onClick={() => act(`/tournaments/${t.id}/register`)}>Записаться</button>}
        </div>
      </div>) : <p className="row text-white/60">Турниров пока нет.</p>}
    </div>
    <div className="glass p-6 mt-10 flex flex-wrap items-center gap-4">
      <div className="mr-auto"><b className="text-xl">Правила простые</b><p className="text-white/60">Стек, блайнды, очки за места и штрафы описаны в регламенте.</p></div>
      <Link to="/rules" className="btn p">Читать регламент</Link>
    </div>
  </>
}

const BL: any[] = [[100, 200], [200, 400], [300, 600], [400, 800], [500, 1000], 0, [1000, 2000], [2000, 4000], [3000, 6000], [4000, 8000], [5000, 10000], 0, [10000, 15000], [15000, 20000], [20000, 30000], [30000, 40000], [40000, 50000]]
const PTS = [150, 110, 85, 65, 50, 40, 30, 20, 15, 10, 5]
// Текст регламента по умолчанию. Разметка: «# Раздел», «- плашка», «Название | значение», остальное абзацы
const RULES0 = `Правила клубных турниров по техасскому холдему. При регистрации на сайте нужно согласиться с регламентом.
Стартовый стек | 25 000
Турниров за вечер | 2–3
Длительность уровня | 10 мин

# Формат турнира
Турнир проходит по техасскому холдему. Каждый игрок начинает со стека в 25 000 фишек. За вечер проводится два или три турнира.

# Блайнды и перерывы
Уровень длится 10 минут, после чего блайнды растут. Между блоками уровней делается перерыв на укрупнение фишек: от 5 до 10 минут, длительность решают игроки.
${BL.map(l => '- ' + (l ? num(l[0]) + '/' + num(l[1]) : 'перерыв')).join('\n')}

# Очки за места
За одним столом играют до 11 игроков, очки за места начисляются так:
${PTS.map((p, i) => (i + 1) + ' место | ' + p).join('\n')}
Если игроков больше 11, играют два стола, и очки начисляются за места с 1 по 20: от 280 за победу до 15 за двадцатое место.

# Штрафы и удаление со стола
Штрафные фишки уходят в общий банк вне ставок.
Показ карт до конца раздачи | 500
Договорённости с соперниками | 1000
Кроме штрафа, игрока можно удалить со стола на 5 минут.

# Сезон и финальный стол
Сезон длится два месяца. В конце сезона десять лучших игроков рейтинга играют финальный стол.`

const parse = (text: string) => {
  const S: any[] = [{ t: '', it: [] }]
  for (const raw of text.split('\n')) {
    const l = raw.trim(); if (!l) continue
    if (l.startsWith('# ')) S.push({ t: l.slice(2), it: [] })
    else if (l.startsWith('- ')) S[S.length - 1].it.push({ k: 'li', a: l.slice(2) })
    else if (l.includes(' | ')) { const [a, ...b] = l.split(' | '); S[S.length - 1].it.push({ k: 'kv', a, b: b.join(' | ') }) }
    else S[S.length - 1].it.push({ k: 'p', a: l })
  }
  return S
}
const groups = (it: any[]) => it.reduce((g: any[], x: any) => { const l = g[g.length - 1]; l && l.k === x.k ? l.xs.push(x) : g.push({ k: x.k, xs: [x] }); return g }, [])

function Top() {
  const { data = [] } = useQ('r', '/rating')
  return <div className="glass p-5">
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="h2" style={{ margin: 0 }}>Топ рейтинга</h2>
      <Link to="/rating" className="text-orange-300 font-bold">Весь рейтинг</Link>
    </div>
    {data.length ? data.slice(0, 5).map((p: any, i: number) => <div key={p.id} className={'flex items-center gap-3 mt-3 ' + (i ? '' : 'text-xl')}>
      <span className={'w-9 h-9 shrink-0 rounded-full grid place-items-center font-bold ' + (i ? 'bg-white/15' : 'bg-[#ff6a00] text-black')}>{i + 1}</span>
      <b className="mr-auto">{p.nick}</b>
      <span className="font-extrabold tabular-nums">{num(p.rating)}</span>
    </div>) : <p className="mt-3 text-white/60">Рейтинг пока пуст.</p>}
  </div>
}

function Venue() {
  const { data: v } = useQ('v', '/venue')
  if (!v?.address) return null
  return <div className="glass p-5 flex flex-col gap-2">
    <h2 className="h2" style={{ margin: 0 }}>Где играем</h2>
    {/малина|malina/i.test(v.name || '') && <img src="/malina.png" alt={v.name} className="h-20 object-contain self-start" />}
    {v.name && <b className="text-xl">{v.name}</b>}
    <div>{v.address}</div>
    {v.desc && <p className="text-white/80">{v.desc}</p>}
    {v.when && <div className="text-orange-300 font-bold">{v.when}</div>}
    {v.how && <p className="text-white/60">{v.how}</p>}
    <div className="flex gap-2 flex-wrap mt-auto pt-2">
      <a className="btn p" target="_blank" rel="noopener noreferrer" href={'https://yandex.ru/maps/?text=' + encodeURIComponent(v.address)}>Открыть на карте</a>
      {v.phone && <a className="btn" href={'tel:' + v.phone.replace(/[^+\d]/g, '')}>{v.phone}</a>}
    </div>
  </div>
}

function VenueForm() {
  const { data: v } = useQ('v', '/venue'), [f, setF] = useState<any>({})
  useEffect(() => { if (v) setF(v) }, [v])
  const F = (k: string, p: string) => <input className="in w-full" placeholder={p} value={f[k] || ''} onChange={e => setF({ ...f, [k]: e.target.value })} />
  return <>
    <h2 className="h2">Место проведения</h2>
    <form className="glass p-4 grid gap-2" onSubmit={e => { e.preventDefault(); act('/admin/venue', f) }}>
      {F('name', 'Название места')}{F('address', 'Адрес (город, улица, дом)')}{F('desc', 'Описание места')}{F('when', 'Когда играем, например: пятница, 19:00')}{F('how', 'Как добраться')}{F('phone', 'Телефон для связи')}
      <button className="btn p justify-self-start">Сохранить</button>
    </form>
  </>
}

function RulesView({ text }: any) {
  const S = parse(text), lead = S[0].it.filter((x: any) => x.k === 'p'), stats = S[0].it.filter((x: any) => x.k === 'kv')
  return <>
    {lead.map((x: any, i: number) => <p key={i} className="mt-3 text-white/60 max-w-[60ch]">{x.a}</p>)}
    {stats.length > 0 && <div className="grid grid-cols-3 gap-3 mt-6 text-center">{stats.map((x: any, i: number) => <div key={i} className="glass p-4">
      <div className="text-xl md:text-3xl font-bold text-orange-300" style={{ fontFamily: 'Unbounded' }}>{x.b}</div>
      <div className="text-sm text-white/60 mt-1">{x.a}</div>
    </div>)}</div>}
    {S.slice(1).map((s: any, n: number) => <section key={n} className="glass p-6 mt-4">
      <div className="flex items-center gap-3 mb-3">
        <span className="w-9 h-9 shrink-0 rounded-full grid place-items-center bg-[#ff6a00] text-black font-bold">{n + 1}</span>
        <h2 className="font-bold text-lg md:text-xl" style={{ fontFamily: 'Unbounded' }}>{s.t}</h2>
      </div>
      <div className="grid gap-3 text-white/80 leading-relaxed">{groups(s.it).map((g: any, j: number) => g.k === 'p'
        ? g.xs.map((x: any, m: number) => <p key={j + '.' + m}>{x.a}</p>)
        : g.k === 'li'
          ? <div key={j} className="flex flex-wrap gap-2">{g.xs.map((x: any, m: number) => <span key={m} className={'px-3 py-1 rounded-full tabular-nums ' + (x.a.toLowerCase() === 'перерыв' ? 'bg-[#ff6a00] text-black font-bold' : 'border border-white/20 bg-white/10')}>{x.a}</span>)}</div>
          : <div key={j} className="grid sm:grid-cols-2 gap-2">{g.xs.map((x: any, m: number) => <div key={m} className="rounded-2xl bg-white/10 px-4 py-3 flex justify-between gap-3"><span className="text-white/60">{x.a}</span><b className="text-orange-300">{x.b}</b></div>)}</div>)}</div>
    </section>)}
  </>
}

function Rules() {
  const { data } = useQ('rules', '/rules')
  return <><h1 className="h1">Регламент</h1>{data && <RulesView text={data.text || RULES0} />}</>
}

function RulesForm() {
  const { data } = useQ('rules', '/rules'), [t, setT] = useState('')
  useEffect(() => { if (data) setT(data.text || RULES0) }, [data])
  return <>
    <h2 className="h2">Регламент</h2>
    <div className="glass p-4 grid gap-3">
      <p className="text-sm text-white/60">Строка «# Название» начинает новый раздел. «- пункт» становится плашкой, «Название | значение» — строкой с цифрой, остальное — абзацами. Строки «Название | значение» до первого раздела показываются крупными карточками.</p>
      <textarea className="in w-full font-mono text-sm" style={{ borderRadius: 20, padding: 14 }} rows={16} value={t} onChange={e => setT(e.target.value)} />
      <div className="flex gap-2 flex-wrap">
        <button className="btn p" onClick={() => act('/admin/rules', { text: t })}>Сохранить</button>
        <button className="btn" onClick={() => setT(RULES0)}>Вернуть исходный текст</button>
        <Link to="/rules" className="btn">Открыть страницу</Link>
      </div>
      <h3 className="text-white/60">Предпросмотр</h3>
      <RulesView text={t} />
    </div>
  </>
}

function Rating() {
  const { data = [] } = useQ('r', '/rating'), [s, setS] = useState('')
  return <>
    <h1 className="h1">Рейтинг</h1>
    <input className="in my-4 w-full" placeholder="Поиск игрока" value={s} onChange={e => setS(e.target.value)} />
    <div className="glass overflow-x-auto"><table className="w-full"><tbody>
      {data.map((p: any, i: number) => ({ p, i })).filter(({ p }: any) => (p.nick || '').toLowerCase().includes(s.toLowerCase())).map(({ p, i }: any) =>
        <tr key={p.id}><td className="w-14 text-orange-300">{i + 1}</td><td>{p.nick}</td><td className="text-right font-extrabold">{num(p.rating)}</td></tr>)}
    </tbody></table></div>
  </>
}

function Auth() {
  const nav = useNavigate(), [reg, setReg] = useState(false), [f, setF] = useState<any>({})
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const go = async (e: any) => { e.preventDefault(); try { await api(reg ? '/auth/register' : '/auth/login', f); qc.invalidateQueries(); nav('/') } catch (x: any) { alert(x.message) } }
  return <form onSubmit={go} className="glass p-6 max-w-sm mx-auto mt-10 grid gap-3">
    <h1 className="h2" style={{ margin: 0 }}>{reg ? 'Регистрация' : 'Вход'}</h1>
    {reg && <><input className="in" placeholder="Имя" onChange={set('firstName')} /><input className="in" placeholder="Фамилия" onChange={set('lastName')} /></>}
    <input className="in" placeholder="Логин" onChange={set('login')} />
    {reg && <input className="in" type="email" placeholder="Email" onChange={set('email')} />}
    <input className="in" type="password" placeholder="Пароль (от 8 символов)" onChange={set('password')} />
    {reg && <label className="text-sm text-white/60"><input type="checkbox" onChange={set('agree')} /> Согласен с регламентом клуба</label>}
    <button className="btn p">{reg ? 'Создать аккаунт' : 'Войти'}</button>
    <button type="button" className="text-white/60" onClick={() => setReg(!reg)}>{reg ? 'Уже есть аккаунт' : 'Регистрация'}</button>
  </form>
}

function Me() {
  const { data: me } = useQ('me', '/auth/me'), { data: log = [] } = useQ('log', '/me/log')
  const [f0, setF] = useState<any>(null), [pw, setPw] = useState<any>({})
  const f = f0 ?? (me ? { firstName: me.firstName || '', lastName: me.lastName || '', email: me.email || '' } : null)
  if (me === null) return <Auth />
  const save = async (u: string, b: any, done: string) => { try { await api(u, b); qc.invalidateQueries(); alert(done); return true } catch (e: any) { alert(e.message); return false } }
  return <>
    <h1 className="h1">{me?.nick}</h1>
    <p className="my-3 text-white/60">Рейтинг: <b className="text-orange-300">{me && num(me.rating)}</b></p>
    {f && <form className="glass p-5 mt-4 grid sm:grid-cols-2 gap-2" onSubmit={e => { e.preventDefault(); save('/me', f, 'Данные сохранены') }}>
      <h2 className="h2 sm:col-span-2" style={{ margin: 0 }}>Мои данные</h2>
      <input className="in" placeholder="Имя" value={f.firstName} onChange={e => setF({ ...f, firstName: e.target.value })} />
      <input className="in" placeholder="Фамилия" value={f.lastName} onChange={e => setF({ ...f, lastName: e.target.value })} />
      <input className="in sm:col-span-2" type="email" placeholder="Email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} />
      <button className="btn p sm:col-span-2 justify-self-start">Сохранить</button>
    </form>}
    <form className="glass p-5 mt-4 grid sm:grid-cols-2 gap-2" onSubmit={async e => { e.preventDefault(); if (await save('/me/password', pw, 'Пароль изменён')) setPw({}) }}>
      <h2 className="h2 sm:col-span-2" style={{ margin: 0 }}>Смена пароля</h2>
      <input className="in" type="password" placeholder="Текущий пароль" value={pw.old || ''} onChange={e => setPw({ ...pw, old: e.target.value })} />
      <input className="in" type="password" placeholder="Новый пароль (от 8 символов)" value={pw.password || ''} onChange={e => setPw({ ...pw, password: e.target.value })} />
      <button className="btn p sm:col-span-2 justify-self-start">Изменить пароль</button>
    </form>
    <h2 className="h2">Журнал рейтинга</h2>
    <div className="glass overflow-x-auto"><table className="w-full"><tbody>
      {log.map((l: any) => <tr key={l.id}><td>{new Date(l.createdAt).toLocaleDateString('ru-RU')}</td><td>{l.oldV} → {l.newV}</td><td>{l.reason}</td></tr>)}
    </tbody></table></div>
  </>
}

function Admin() {
  const { data: us = [] } = useQ('au', '/admin/users'), { data: ts = [] } = useQ('t', '/tournaments')
  const [f, setF] = useState<any>({ title: '', startsAt: '' }), [r, setR] = useState<any>({})
  const ed = (id: number, k: string) => (e: any) => setR({ ...r, [id]: { ...r[id], [k]: e.target.value } })
  return <>
    <h1 className="h1">Админка</h1>
    <VenueForm />
    <RulesForm />
    <h2 className="h2">Турниры</h2>
    <form className="glass p-4 flex gap-2 flex-wrap" onSubmit={e => { e.preventDefault(); act('/admin/tournaments', f) }}>
      <input className="in flex-1" placeholder="Название" onChange={e => setF({ ...f, title: e.target.value })} />
      <input className="in" type="datetime-local" onChange={e => setF({ ...f, startsAt: e.target.value })} />
      <button className="btn p">Создать</button>
    </form>
    <div className="glass overflow-hidden mt-3">{ts.map((t: any) => <div key={t.id} className="row">
      <b>{t.title}</b>
      <div className="flex gap-2 flex-wrap">
        <select className="in" value={t.status} onChange={e => act(`/admin/tournaments/${t.id}/status`, { status: e.target.value })}>{Object.keys(ST).map(k => <option key={k} value={k}>{ST[k]}</option>)}</select>
        <Link to={`/dealer/${t.id}`} className="btn p">Панель дилера</Link>
      </div>
    </div>)}</div>
    <h2 className="h2">Игроки и рейтинг</h2>
    <div className="glass overflow-x-auto"><table className="w-full"><tbody>
      {us.filter((u: any) => u.role === 'player').map((u: any) => <tr key={u.id + '-' + u.rating + '-' + u.blocked}>
        <td><b>{u.nick}</b><div className="text-sm text-white/60">{u.login}, {u.email}</div></td>
        <td><div className="flex gap-2 flex-wrap">
          <input className="in w-28" type="number" defaultValue={u.rating} onChange={ed(u.id, 'value')} />
          <input className="in" placeholder="Причина (обязательно)" onChange={ed(u.id, 'reason')} />
          <button className="btn" onClick={() => act(`/admin/users/${u.id}/rating`, { value: r[u.id]?.value ?? u.rating, reason: r[u.id]?.reason })}>Сохранить</button>
        </div></td>
        <td><div className="flex gap-2">
          <button className="btn" onClick={() => act(`/admin/users/${u.id}/block`, { blocked: !u.blocked })}>{u.blocked ? 'Разблокировать' : 'Блок'}</button>
          <button className="btn" onClick={() => { const p = prompt('Новый временный пароль (от 8 символов)'); if (p) act(`/admin/users/${u.id}/password`, { password: p }) }}>Пароль</button>
        </div></td>
      </tr>)}
    </tbody></table></div>
  </>
}

function Dealer() {
  const { id } = useParams(), [timer, setTimer] = useState(false), [pick, setPick] = useState(''), now = useNow()
  const { data: t } = useQ('d' + id, '/tournaments/' + id, { refetchInterval: 2000 }), { data: us = [] } = useQ('au', '/admin/users')
  if (!t) return null
  const ev = (userId: number, type: string, amount = 0, comment = '') => act(`/admin/tournaments/${id}/event`, { userId, type, amount, comment })
  const bank = t.events.filter((e: any) => e.type === 'penalty').reduce((s: number, e: any) => s + e.amount, 0)
  const free = us.filter((u: any) => u.role === 'player' && !t.entries.some((e: any) => e.userId === u.id))
  const lab: any = { out: 'Вылет', penalty: 'Штраф', timeout: 'Удалён со стола на 5 минут' }
  const tables: any[] = t.tables || [], un = t.entries.filter((e: any) => e.place == null && !e.tableId), out = t.entries.filter((e: any) => e.place).sort((a: any, b: any) => a.place - b.place)
  const seat = (userId: number, v: string) => v && act(`/admin/tournaments/${id}/seat`, { userId, tableId: v === 'none' ? null : +v })
  const row = (e: any) => {
    const left = e.timeoutUntil ? Math.ceil((new Date(e.timeoutUntil).getTime() - now) / 1000) : 0
    return <div key={e.id} className="row">
      <b>{e.user.nick}</b>
      <div className="flex gap-2 flex-wrap items-center">
        {left > 0 && <b className="text-orange-300">{mm(left)}</b>}
        <button className="btn" onClick={() => ev(e.userId, 'out')}>Вылет</button>
        <button className="btn" onClick={() => ev(e.userId, 'penalty', 500, 'показ карт до конца раздачи')}>500</button>
        <button className="btn" onClick={() => ev(e.userId, 'penalty', 1000, 'договорённости с соперниками')}>1000</button>
        <button className="btn" onClick={() => ev(e.userId, 'timeout')}>5 мин</button>
        <select className="in" value="" onChange={x => seat(e.userId, x.target.value)}>
          <option value="">{e.tableId ? 'Пересадить' : 'Посадить за стол'}</option>
          {e.tableId && <option value="none">Убрать со стола</option>}
          {tables.filter((tb: any) => tb.id !== e.tableId).map((tb: any) => <option key={tb.id} value={tb.id}>{tb.name}</option>)}
        </select>
      </div>
    </div>
  }
  return <>
    <div className="glass p-5 flex items-center gap-4 flex-wrap">
      <div><h1 className="h1" style={{ fontSize: 28 }}>{t.title}</h1><span className="text-white/60">{ST[t.status]}. В игре: {t.entries.filter((e: any) => e.place == null).length} из {t.entries.length}</span></div>
      <div className="ml-auto text-right"><div className="text-white/60">Штрафной банк</div><b className="text-2xl text-orange-300">{num(bank)}</b></div>
      <button className="btn p" onClick={() => setTimer(true)}>Таймер</button>
    </div>
    <TSettings t={t} />
    {t.entries.filter((e: any) => e.place == null).length > 11 && tables.length < 2 && <p className="mt-4 px-4 py-3 rounded-2xl border border-orange-500/60 bg-orange-500/10 text-orange-200">Игроков больше 11: по регламенту играют два стола. Добавьте второй стол и рассадите игроков.</p>}
    <div className="flex gap-2 mt-4 flex-wrap items-center">
      <button className="btn p" onClick={() => act(`/admin/tournaments/${id}/tables`, {})}>Добавить стол</button>
      <span className="text-white/60">Столов: {tables.length}. Игроков без стола: {un.length}</span>
    </div>
    <div className="grid md:grid-cols-2 gap-4 mt-4">{tables.map((tb: any) => {
      const ps = t.entries.filter((e: any) => e.tableId === tb.id && e.place == null)
      return <div key={tb.id} className="glass p-4">
        <div className="flex items-center gap-2 px-2">
          <h3 className="font-bold mr-auto" style={{ fontFamily: 'Unbounded' }}>{tb.name}</h3>
          <span className="text-white/60">{ps.length} из 11</span>
          <button className="btn" onClick={() => confirm(`Удалить «${tb.name}»? Игроки останутся без стола.`) && act(`/admin/tables/${tb.id}/delete`)}>Удалить</button>
        </div>
        {ps.length ? ps.map(row) : <p className="text-white/60 px-2 mt-3">За столом никого. Посадите игроков из списка «Без стола».</p>}
      </div>
    })}</div>
    {un.length > 0 && <><h2 className="h2">Без стола</h2><div className="glass overflow-hidden">{un.map(row)}</div></>}
    {out.length > 0 && <><h2 className="h2">Выбыли</h2><div className="glass overflow-hidden">{out.map((e: any) => <div key={e.id} className="row opacity-60"><b>{e.user.nick}</b><span>{e.place === 1 ? 'Победитель' : e.place + ' место'}</span></div>)}</div></>}
    <p className="text-sm text-white/60 mt-3">Штраф 500 — показ карт до конца раздачи. Штраф 1000 — договорённости с соперниками. Кнопка «5 мин» удаляет игрока со стола на пять минут.</p>
    <div className="flex gap-2 mt-4">
      <select className="in" value={pick} onChange={e => setPick(e.target.value)}><option value="">Добавить игрока</option>{free.map((u: any) => <option key={u.id} value={u.id}>{u.nick}</option>)}</select>
      <button className="btn" onClick={() => pick && act(`/tournaments/${id}/register`, { userId: +pick })}>Добавить</button>
    </div>
    <h2 className="h2">Журнал событий</h2>
    <div className="glass overflow-hidden">{t.events.length ? t.events.map((e: any) => <div key={e.id} className="row">
      {lab[e.type]}{e.amount ? ' ' + e.amount : ''}: {t.entries.find((x: any) => x.userId === e.userId)?.user.nick}{e.comment && ` (${e.comment})`}
    </div>) : <p className="row text-white/60">Событий пока нет. Вылеты и штрафы появятся здесь.</p>}</div>
    {timer && <Timer tid={id} title={t.title} onClose={() => setTimer(false)} />}
  </>
}

function TSettings({ t }: any) {
  const loc = (d: string) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16) }
  const [f, setF] = useState<any>({ title: t.title, startsAt: loc(t.startsAt), stack: t.stack, maxPlayers: t.maxPlayers })
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value })
  return <div className="glass p-4 mt-4">
    <div className="flex gap-2 flex-wrap items-center">
      <b className="mr-auto">Статус турнира</b>
      {Object.keys(ST).map(k => <button key={k} className={'btn ' + (t.status === k ? 'p' : '')} onClick={() => act(`/admin/tournaments/${t.id}/update`, { status: k })}>{ST[k]}</button>)}
    </div>
    <details className="mt-3"><summary className="cursor-pointer text-white/60">Изменить название, дату, стек, число мест</summary>
      <form className="grid sm:grid-cols-2 gap-2 mt-3" onSubmit={e => { e.preventDefault(); act(`/admin/tournaments/${t.id}/update`, f) }}>
        <input className="in" value={f.title} onChange={set('title')} placeholder="Название" />
        <input className="in" type="datetime-local" value={f.startsAt} onChange={set('startsAt')} />
        <input className="in" type="number" value={f.stack} onChange={set('stack')} placeholder="Стек" />
        <input className="in" type="number" value={f.maxPlayers} onChange={set('maxPlayers')} placeholder="Мест" />
        <button className="btn p sm:col-span-2">Сохранить</button>
      </form>
    </details>
  </div>
}

const leftOf = (s: any, now: number) => Math.max(0, Math.ceil((s.running ? s.endsAt - (now + s.off) : s.leftMs) / 1000))
const useClock = (id: any) => useQ('clock' + id, `/tournaments/${id}/timer`, { refetchInterval: 1000, queryFn: async () => { const d = await api(`/tournaments/${id}/timer`); return { ...d, off: d.now - Date.now() } } })

function TimerFace({ s, now, title }: any) {
  const cur = s.levels[s.i], nx = s.levels[s.i + 1], left = leftOf(s, now), p = Math.min(1, left / (cur.min * 60)), C = 2 * Math.PI * 46
  return <div className="text-center w-full">
    <div className="text-white/60 text-lg md:text-2xl">{title}</div>
    <div className="relative mx-auto my-4" style={{ width: 'min(86vw, 58vh)', aspectRatio: '1' }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <defs><linearGradient id="og" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffb066" /><stop offset="1" stopColor="#ff6a00" /></linearGradient></defs>
        <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="3.5" />
        <circle cx="50" cy="50" r="46" fill="none" stroke="url(#og)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - p)} style={{ filter: 'drop-shadow(0 0 2px rgba(255,106,0,.9))' }} />
      </svg>
      <div className="glass absolute grid place-content-center gap-1" style={{ inset: '9%', borderRadius: '50%' }}>
        <div className="text-white/60" style={{ fontSize: 'min(3.4vw, 2.6vh)' }}>{cur.brk ? 'Перерыв' : 'Уровень ' + s.levels.slice(0, s.i + 1).filter((x: any) => !x.brk).length}</div>
        <div className="font-extrabold tabular-nums leading-none" style={{ fontSize: 'min(17vw, 13vh)' }}>{mm(left)}</div>
        <div className="font-bold" style={{ fontFamily: 'Unbounded', fontSize: 'min(5.4vw, 4.2vh)' }}>{blind(cur)}</div>
      </div>
    </div>
    <div className="text-white/60 text-lg md:text-3xl">Следующий уровень: <b className="text-white">{nx ? blind(nx) : 'финал'}</b></div>
  </div>
}

function Timer({ tid, title, onClose }: any) {
  const { data: s } = useClock(tid), now = useNow(250), el = useRef<any>(null), [cfg, setCfg] = useState<any>(null)
  if (!s) return null
  const ctl = (a: string) => act(`/admin/tournaments/${tid}/timer/${a}`)
  const save = async (e: any) => {
    e.preventDefault(); const min = Math.round(+cfg.minutes), levels: any[] = []
    for (const raw of cfg.blinds.split('\n')) {
      const l = raw.trim(); if (!l) continue
      const b = l.match(/^перерыв\s*(\d+)?$/i), m = l.match(/^(\d+)\s*\/\s*(\d+)$/)
      if (b) levels.push({ brk: true, min: +b[1] || 5 }); else if (m) levels.push({ sb: +m[1], bb: +m[2], min })
      else return alert(`Не понял строку «${l}». Пишите «100/200» или «перерыв 5»`)
    }
    if (!levels.length || levels[0].brk) return alert('Список должен начинаться с блайндов')
    await act(`/admin/tournaments/${tid}/timer/settings`, { levels }); setCfg(null)
  }
  return <div ref={el} className="fixed inset-0 z-40 grid place-items-center p-3 bg-black overflow-auto">
    <div className="bg" />
    <div className="relative w-full max-w-4xl py-4">
      <div className="flex gap-2 flex-wrap items-center">
        <b>Poker Timer Pro</b><span className="mr-auto" />
        <button className="btn" onClick={() => el.current?.requestFullscreen?.()}>Во весь экран</button>
        <button className="btn" onClick={() => window.open('/tv/' + tid, '_blank')}>На второй экран</button>
        <button className="btn" onClick={() => { if (document.fullscreenElement) document.exitFullscreen(); onClose() }}>Закрыть</button>
      </div>
      <TimerFace s={s} now={now} title={title} />
      <div className="flex gap-2 justify-center flex-wrap">
        <button className="btn" onClick={() => ctl('prev')}>Назад</button>
        <button className="btn p" onClick={() => ctl(s.running ? 'pause' : 'start')}>{s.running ? 'Пауза' : 'Старт'}</button>
        <button className="btn" onClick={() => ctl('next')}>Дальше</button>
        <button className="btn" onClick={() => confirm('Сбросить таймер на первый уровень?') && ctl('reset')}>Сброс</button>
        <button className="btn" onClick={() => setCfg(cfg ? null : { minutes: s.levels.find((l: any) => !l.brk)?.min || 10, blinds: s.levels.map((l: any) => l.brk ? 'перерыв ' + l.min : l.sb + '/' + l.bb).join('\n') })}>Настройки</button>
      </div>
      <p className="text-center text-sm text-white/50 mt-3">Экран для участников: <span className="select-all">{location.origin}/tv/{tid}</span></p>
      {cfg && <form className="glass p-4 mt-4 grid gap-2" onSubmit={save}>
        <label className="text-white/60">Минут на уровень <input className="in w-24 ml-2" type="number" value={cfg.minutes} onChange={e => setCfg({ ...cfg, minutes: e.target.value })} /></label>
        <textarea className="in w-full font-mono text-sm" style={{ borderRadius: 20, padding: 14 }} rows={10} value={cfg.blinds} onChange={e => setCfg({ ...cfg, blinds: e.target.value })} />
        <p className="text-sm text-white/50">Одна строка на уровень: «100/200». Перерыв: «перерыв 10» (минуты). Сохранение сбрасывает таймер на первый уровень.</p>
        <button className="btn p justify-self-start">Сохранить настройки</button>
      </form>}
    </div>
  </div>
}

// экран для участников: открывается без входа, например на телевизоре у стола
function TV() {
  const { id } = useParams(), now = useNow(250), { data: s } = useClock(id), pi = useRef(-1), left = s ? leftOf(s, now) : 0
  useEffect(() => { if (!s) return; if ((left === 60 && s.running) || (pi.current >= 0 && pi.current !== s.i)) beep(); pi.current = s.i }, [left, s?.i])
  return <div className="min-h-screen grid place-items-center p-4 cursor-pointer select-none" onClick={() => document.documentElement.requestFullscreen?.()}>
    <div className="bg" />
    {s ? <TimerFace s={s} now={now} title={s.title} /> : <p className="text-white/50">Загрузка…</p>}
    {!document.fullscreenElement && <p className="fixed bottom-3 left-0 right-0 text-center text-white/30 text-sm">Нажмите на экран, чтобы включить полный экран и звук</p>}
  </div>
}

// плавающая панель таймеров для админа: видна на любой странице, сигналит за минуту до смены уровня и при смене
function TimerDock() {
  const { data: ts = [] } = useQ('timers', '/timers', { refetchInterval: 1500, queryFn: async () => (await api('/timers')).map((x: any) => ({ ...x, off: x.now - Date.now() })) })
  const now = useNow(500), seen = useRef<any>({}), [hover, setHover] = useState(false), [flash, setFlash] = useState(0), [openId, setOpenId] = useState<any>(null)
  useEffect(() => {
    ts.forEach((x: any) => {
      const left = leftOf(x, now), p = seen.current[x.tid] || { i: x.i, w: false }
      if (p.i !== x.i) { beep(); setFlash(Date.now()); p.i = x.i; p.w = false }
      else if (x.running && left <= 60 && left > 0 && !p.w) { beep(); setFlash(Date.now()); p.w = true }
      seen.current[x.tid] = p
    })
  }, [Math.floor(now / 1000), ts])
  const hot = now - flash < 8000
  return <>
    {ts.length > 0 && <div className="fixed bottom-4 right-4 z-30 flex flex-col items-end gap-2" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {(hover || hot) && <div className={'glass w-72 overflow-hidden ' + (hot ? 'animate-pulse' : '')} style={hot ? { borderColor: '#ff6a00' } : {}}>
        {ts.map((x: any) => <button key={x.tid} className="row w-full text-left" onClick={() => setOpenId(x.tid)}>
          <span><b>{x.title}</b><span className="block text-sm text-white/60">{blind(x.levels[x.i])}{x.running ? '' : ', пауза'}</span></span>
          <b className="tabular-nums text-orange-300">{mm(leftOf(x, now))}</b>
        </button>)}
      </div>}
      <button className="btn p" onClick={() => setHover(!hover)}>Таймеры: {ts.length}</button>
    </div>}
    {openId && <Timer tid={openId} title={ts.find((x: any) => x.tid === openId)?.title || ''} onClose={() => setOpenId(null)} />}
  </>
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={qc}><BrowserRouter><Routes>
    <Route path="/tv/:id" element={<TV />} />
    <Route path="*" element={<Layout><Routes>
      <Route path="/" element={<Home />} />
      <Route path="/rating" element={<Rating />} />
      <Route path="/rules" element={<Rules />} />
      <Route path="/login" element={<Auth />} />
      <Route path="/me" element={<Me />} />
      <Route path="/admin" element={<Guard><Admin /></Guard>} />
      <Route path="/dealer/:id" element={<Guard><Dealer /></Guard>} />
    </Routes></Layout>} />
  </Routes></BrowserRouter></QueryClientProvider>
)
