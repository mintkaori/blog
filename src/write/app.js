// 글쓰기 화면: 글과 책을 쓰고, 누르면 GitHub 저장소에 올린다. 쓰는 중인 것은 이 기기에만 있다.
import { drafts } from './drafts.js'
import { storage } from './github.js'
import { admin as session, loginUrl, signOut, via } from './admin.js'
import { check, compose, parse } from './head.js'
import { KEY, forget as unregister, keep as entrust, own, owner, recall, secret as saved, vault } from './key.js'
import { remember, settle, until } from './live.js'
import { render } from './markdown.js'
import { drop, folder, gone, remove, restore } from './posts.js'

const $ = s => document.querySelector(s), site = JSON.parse($('#site').textContent), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const local = location.hostname === '127.0.0.1', shared = location.origin === site.origin, body = document.body
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') }, clock = () => new Date().toLocaleTimeString('ko', { hour: 'numeric', minute: '2-digit' })
const BOOKS = { id: 'books', name: '서재' }, boards = [...site.boards, BOOKS], STEPS = [1, 2, 3, 4, 6, 9, 12, 16, 21, 28], weight = n => STEPS.filter(s => n >= s).length
// 놀이터에서 등록하러 왔으면(?back=), 등록한 뒤 있던 자리로 돌아간다
const back = (b => b && /^\/(?!\/)/.test(b) ? b : '')(new URLSearchParams(location.search).get('back')), home = () => { if (back) location.href = back }
let server = false, store, files = [], posts = new Map(), shelf = { books: [] }, mine = new Map(), open = site.boards[0].id, now = null, busy = false

// ---------- 알림 ----------
const say = (text, bad, html) => { const p = $('#state'); p.classList.toggle('bad', !!bad); html ? p.innerHTML = text : p.textContent = text }
const also = (text, act) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = act; $('#state').append(' ', b) }
const ask = (title, yes, inside = []) => new Promise(done => { const d = $('#sure'); d.querySelector('h2').textContent = title; d.querySelector('[value=yes]').textContent = yes; d.querySelector('.why').replaceChildren(...inside); d.returnValue = ''; d.showModal(); d.onclose = () => done(d.returnValue === 'yes') })
const para = (text, cls) => Object.assign(document.createElement('p'), { textContent: text, className: cls || '' })

// ---------- 열쇠 ----------
const secret = () => local ? location.hash.slice(1) || sessionStorage.getItem(KEY) : saved()
async function enter(key, keep) {
  const s = storage({ repo: site.repo, key, local: local || (server && via('gh')) }); await s.hello(); store = s; if (server) return admin(); if (local) { sessionStorage.setItem(KEY, key); history.replaceState(null, '', location.pathname) } else if (keep) { localStorage.setItem(KEY, key); own(true); entrust(key) }
  $('#key').classList.replace('main', 'quiet'); $('#key').textContent = local ? '내 컴퓨터' : '열쇠 있음'; $('#key').disabled = local; await refresh(); offer()
}
let joining = null
/** 저장해 둔 열쇠로 잇는다. 잇는 중이면 그것을 기다리고, 끊겼었으면 다시 잇는다 */
const join = () => joining ??= enter(server ? '' : secret(), false).finally(() => { joining = null })
/** 올릴 수 있나. 열쇠를 넣은 기기에서는 확인이 늦거나 인터넷이 끊겨도 다시 묻지 않고, 넣은 적이 없을 때만 묻는다 */
const ready = async () => { if (!store && (server || secret())) { say('열쇠를 확인하는 중이에요'); await join() } if (!store) $('#key').click(); return !!store }
// 관리자로 로그인했으면 열쇠 단추가 로그아웃이 된다
async function admin() { const k = $('#key'); k.classList.replace('main', 'quiet'); k.textContent = '로그아웃'; k.onclick = async () => { await signOut(); location.reload() }; await refresh(); offer() }
/** 열쇠가 있어도 나은이의 가족 기기일 수 있다. 글방과 놀이터에 고치기 단추를 보일지 처음 한 번만 묻는다 */
function offer() { $('#offer').hidden = local || owner() !== null }
for (const b of document.querySelectorAll('#offer button')) b.onclick = () => { own(b.value === 'yes'); offer(); if (b.value === 'yes' && back) return home(); say(b.value === 'yes' ? '이제 글방 화면에서도 새 글·고치기·지우기를 할 수 있어요.' : '') }
$('#owner').onchange = e => { own(e.target.checked); offer() }
$('#login').href = loginUrl()
$('#make').href = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: '민트쌤 글방', description: '글방에 글 올리기', target_name: site.repo.split('/')[0], expires_in: '365', contents: 'write' })}`
$('#key').onclick = () => { $('#keys-note').textContent = ''; $('#secret').value = ''; $('#forget').hidden = $('#owner').parentElement.hidden = !saved(); $('#owner').checked = !!owner(); $('#recall').hidden = !vault || !!saved(); $('#keys').showModal() }
$('#keys [data-close]').onclick = () => $('#keys').close()
$('#forget').onclick = () => { unregister(); location.reload() }
$('#recall button').onclick = async () => { const key = await recall(); if (!key) return $('#secret').focus(); $('#secret').value = key; $('#keep').click() }
$('#keys form').onsubmit = e => { if (e.submitter === $('#keep') || !e.submitter) { e.preventDefault(); $('#keep').onclick() } }
$('#keep').onclick = async () => { const key = $('#secret').value.trim(); if (!key) return; $('#keep').disabled = true; $('#keys-note').textContent = ''; try { await enter(key, true); $('#secret').value = ''; $('#keys').close(); home() } catch (e) { $('#keys-note').textContent = e.message } finally { $('#keep').disabled = false } }

// ---------- 저장소의 글과 책 ----------
async function refresh() {
  say('글 목록을 불러오는 중이에요'); files = await store.files(); const seen = new Map()
  try { for (const p of await (await fetch(`${site.base}write/posts.json?${Date.now()}`, { cache: 'no-store' })).json()) seen.set(p.sha, p) } catch {}
  const next = new Map(); await Promise.all(files.map(async f => { const m = f.path.match(/^posts\/(\w+)\/(\d+)\/post\.md$/); if (!m) return; let p = seen.get(f.sha); if (!p) { try { const { title, date, summary } = parse(await store.text(f.sha)); p = { title, date, summary } } catch { p = { title: '(읽지 못한 글)', date: '' } } } next.set(`${m[1]}/${m[2]}`, { ...p, board: m[1], n: +m[2], sha: f.sha }) })); posts = next
  const b = files.find(f => f.path === 'books.json'); if (b) shelf = JSON.parse(await store.text(b.sha)); say(''); list(); arm()
}
const inBoard = id => id === 'books' ? shelf.books.map(b => ({ ...b, key: 'books/' + b.id, date: b.read || '' })) : [...posts.values()].filter(p => p.board === id).map(p => ({ ...p, key: `${p.board}/${p.n}` })).sort((a, b) => b.date.localeCompare(a.date) || b.n - a.n)
function list() {
  $('#boards').replaceChildren(...boards.map(b => {
    const li = document.createElement('li'), up = inBoard(b.id), own = [...mine.values()].filter(d => d.board === b.id && !up.some(u => u.key === d.id)).sort((x, y) => y.at - x.at)
    li.innerHTML = `<button type="button" class="board w${weight(up.length)}" aria-expanded="${b.id === open}">${esc(b.name)}</button><ul><li><button type="button" class="new">${b.id === 'books' ? '책 꽂기' : '새 글'}</button></li>${[...own.map(d => ({ key: d.id, title: d.title, mark: '쓰는 중' })), ...up.map(u => ({ key: u.key, title: u.title, mark: mine.has(u.key) ? '고치는 중' : u.date.slice(2).replaceAll('-', '.') })), ...(store ? gone() : []).filter(g => g.key.startsWith(b.id + '/') && !posts.has(g.key)).map(g => ({ key: 'gone:' + g.key, title: g.title, mark: '지운 글' }))].map(i => `<li><button type="button" class="item" data-key="${esc(i.key)}" aria-current="${now?.id === i.key}"><b>${esc(i.title) || '제목 없음'}</b><i>${esc(i.mark)}</i></button></li>`).join('')}</ul>`
    li.querySelector('.board').onclick = () => { open = open === b.id ? '' : b.id; list() }; li.querySelector('.new').onclick = () => start(b.id); for (const i of li.querySelectorAll('.item')) i.onclick = () => i.dataset.key.startsWith('gone:') ? work(() => dig(i.dataset.key.slice(5))) : load(i.dataset.key); return li
  }))
}

// ---------- 쓰는 중인 것 ----------
const fresh = board => ({ id: `${board}/new-${Date.now().toString(36)}`, board, title: '', at: Date.now(), ...(board === 'books' ? { author: '', line: '', review: '', read: '', rating: '' } : { date: today(), summary: '', body: '', pictures: [] }) })
$('#look').hidden = true
const start = board => { open = board; show(fresh(board)); $(board === 'books' ? '#query' : '#title').focus() }
async function load(key) {
  if (mine.has(key)) return show(mine.get(key)); const [board, n] = key.split('/')
  try {
    if (board === 'books') { const b = shelf.books.find(b => b.id === n); return show({ ...structuredClone(b), id: key, board, up: true, at: 0 }) }
    say('글을 여는 중이에요'); const p = posts.get(key), text = parse(await store.text(p.sha)); say(''); show({ ...text, id: key, board, n: p.n, up: true, pictures: [], at: 0 })
  } catch (e) { say(e.message, true) }
}
/** 지운 글을 꺼낸다. 쓰던 글로 열리고, 올리면 있던 자리(주소)에 다시 나타난다 */
async function dig(key) {
  const g = gone().find(g => g.key === key), [board, n] = key.split('/'), isText = f => f.path.endsWith('/post.md'); say('지운 글을 꺼내는 중이에요')
  const text = parse(await store.text(g.files.find(isText).sha)), pictures = await Promise.all(g.files.filter(f => !isText(f)).map(async f => ({ name: f.path.slice(folder(key).length), blob: await store.blob(f.sha) })))
  const d = { ...text, id: `${board}/new-${Date.now().toString(36)}`, board, n: +n, pictures, at: Date.now() }; mine.set(d.id, d); await drafts.save(d); drop(key); show(d); say('꺼냈어요. 고쳐서 올리면 있던 자리에 다시 나타나요.')
}
/** 주소 끝의 #new/게시판, #게시판/번호로 바로 연다. 글방 화면의 단추가 이렇게 부른다 */
async function jump() {
  const to = local ? '' : decodeURIComponent(location.hash.slice(1)), [a, b] = to.split('/'); if (!to) return
  if (a === 'register') return store && owner() ? home() : $('#key').click()
  if (a === 'new') return boards.some(x => x.id === b) && start(b); if (!boards.some(x => x.id === a) || now?.id === to) return
  if (!b) { open = a; return list() } if (mine.has(to) || posts.has(to) || (a === 'books' && shelf.books.some(x => x.id === b))) { open = a; return load(to) }
  if (b.startsWith('new-')) return start(a); if (store) say('그 글이 없어요. 이미 지운 글일 수 있어요.', true)
}
addEventListener('hashchange', jump)
const mark = id => { if (!local) history.replaceState(null, '', location.pathname + (id ? '#' + id : '')) }
let saving, pending = null
/** 미뤄 둔 저장을 마친다. 다른 글로 넘어갈 때도 부른다 */
async function flush() { clearTimeout(saving); const d = pending; pending = null; if (!d) return; try { await drafts.save(d); if (now === d) say(`이 기기에 저장했어요 ${clock()}`) } catch { say('이 기기에 저장하지 못했어요. 브라우저의 저장 공간을 확인해 주세요.', true) } list() }
const forget = async d => { if (pending === d) pending = null; mine.delete(d.id); await drafts.drop(d.id) }
const touch = () => { if (!now) return; if (pending !== now) flush(); pending = now; now.at = Date.now(); mine.set(now.id, now); clearTimeout(saving); saving = setTimeout(flush, 500); arm() }
addEventListener('visibilitychange', () => document.hidden && flush())
const FIELD = { post: { title: '#title', summary: '#summary', date: '#date', body: '#body' }, book: { title: '#b-title', author: '#b-author', line: '#b-line', review: '#b-review', read: '#b-read', rating: '#b-rating' } }
const kind = () => now?.board === 'books' ? 'book' : 'post'
function show(d) {
  flush(); now = d; mark(d.id); body.classList.add('editing'); $('#blank').hidden = true; $('#post').hidden = kind() !== 'post'; $('#book').hidden = kind() !== 'book'
  for (const [k, s] of Object.entries(FIELD[kind()])) $(s).value = d[k] ?? ''
  if (kind() === 'book') { $('#found').hidden = true; $('#found-note').textContent = ''; $('#query').value = ''; $('#b-away').textContent = d.up ? '책 빼기' : '지우기' }
  $('#look').hidden = kind() === 'book'; see(kind() === 'post' && side); say(''); list(); arm(); draw(true); scrollTo(0, 0); $('main').scrollTop = 0
}
for (const [k, set] of Object.entries(FIELD)) for (const [name, s] of Object.entries(set)) $(s).addEventListener('input', () => { if (!now || kind() !== k) return; now[name] = $(s).value; touch(); draw() })
for (const s of ['#title', '#summary', '#b-title']) $(s).addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ({ '#title': $('#summary'), '#summary': $('#body'), '#b-title': $('#b-author') })[s].focus() } })
const arm = () => { const ready = !!now?.title.trim() && (kind() === 'book' || !!now.body.trim()); $('#send').disabled = busy || !ready || (now.up && !mine.has(now.id)); $('#send').textContent = now?.up ? '고친 것 올리기' : '올리기' }
$('#back').onclick = () => { body.classList.remove('editing'); see(false); now = null; mark(''); $('#blank').hidden = false; $('#post').hidden = $('#book').hidden = true; list(); arm() }
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (now) touch() } if ((e.ctrlKey || e.metaKey) && e.key === 'b' && document.activeElement === $('#body')) { e.preventDefault(); put('bold') } })

// ---------- 본문 꾸미기 ----------
const area = $('#body'), insert = (text, from = area.selectionStart, to = area.selectionEnd, pick) => { area.focus(); area.setRangeText(text, from, to, 'end'); if (pick) area.setSelectionRange(from + pick[0], from + pick[1]); area.dispatchEvent(new Event('input')) }
const block = (text, pick) => { const at = area.selectionEnd, before = area.value.slice(0, at), gap = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n', after = area.value.slice(at).startsWith('\n') ? '\n' : '\n\n'; insert(gap + text + after, at, at, pick && pick.map(p => p + gap.length)) }
const lines = mark => { const a = area.value.lastIndexOf('\n', area.selectionStart - 1) + 1, z = area.selectionEnd, text = area.value.slice(a, z) || ''; insert(text.split('\n').map(l => mark + l).join('\n'), a, z) }
const wrap = (a, b, hint) => { const s = area.selectionStart, t = area.value.slice(s, area.selectionEnd) || hint; insert(a + t + b, s, area.selectionEnd, [a.length, a.length + t.length]) }
const PUT = {
  head: () => lines('## '), bold: () => wrap('**', '**', '굵은 글'), list: () => lines('- '), quote: () => lines('> '), link: () => wrap('[', '](https://)', '보일 글'), photo: () => $('#file').click(),
  bars: () => block('```막대\n제목: 무엇을 견주는지\n단위: 명\n먼저 | 12\n* 나중 | 27\n```', [10, 18]), flow: () => block('```흐름\n수업 순서: 묻기(왜 그럴까) > 해 보기 > 나누기\n```', [6, 11]),
  table: () => block('| 항목 | 내용 |\n|---|---|\n| 하나 | 설명 |', [2, 4]), versus: () => { want = 2; say('견줄 그림 두 장을 함께 골라 주세요.'); $('#file').click() },
}, put = name => PUT[name]()
let want = 0
for (const b of document.querySelectorAll('[data-put]')) { b.addEventListener('mousedown', e => e.preventDefault()); b.onclick = () => put(b.dataset.put) }

// ---------- 그림: 올리기 전에 줄이고, 찍은 곳 같은 속 기록을 지운다 ----------
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp|avif|bmp|heic|heif)$/.test(file.type)) { if (file.size > 40e6) throw new Error('40MB보다 큰 파일은 올릴 수 없어요.'); if (!/^(image\/(gif|svg\+xml)|video\/(mp4|webm))$/.test(file.type)) throw new Error('사진이나 mp4 영상만 넣을 수 있어요.'); return { blob: file, ext: file.type === 'image/svg+xml' ? 'svg' : file.type.split('/')[1] } }
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('이 사진은 열 수 없어요. JPG로 바꿔 넣어 주세요.') }), k = Math.min(1, 2080 / b.width, 2600 / b.height), c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * k), height: Math.round(b.height * k) })
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); const out = type => new Promise(ok => c.toBlob(ok, type, .88)); let blob = await out('image/webp'); if (blob?.type !== 'image/webp') blob = await out('image/jpeg'); return { blob, ext: blob.type === 'image/webp' ? 'webp' : 'jpg' }
}
async function add(list) {
  if (!now || kind() !== 'post') return; const d = now, names = []
  for (const file of list) try { const { blob, ext } = await shrink(file), name = `p${Date.now().toString(36)}${names.length}.${ext}`; d.pictures.push({ name, blob }); names.push(name) } catch (e) { say(e.message, true) }
  if (!names.length || now !== d) return
  if (want === 2 && names.length === 2) block(`\`\`\`비교\n설명: 손잡이를 움직여 보세요.\n전 | ${names[0]}\n후 | ${names[1]}\n\`\`\``); else { const text = names.map(n => `![사진 설명](${n})`).join('\n'); block(text, [2, 7]) } want = 0
}
$('#file').onchange = e => { add([...e.target.files]); e.target.value = '' }
$('#file').oncancel = () => { want = 0 }
area.addEventListener('paste', e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); add(f) } })
for (const t of ['dragover', 'dragleave', 'drop']) addEventListener(t, e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); body.classList.toggle('over', t === 'dragover'); if (t === 'drop') add([...e.dataTransfer.files]) })

// ---------- 미리보기 ----------
const frame = $('#paper iframe'), urls = new Map()
const pictures = d => new Proxy(new Map(), { get: (_, k) => k !== 'get' ? undefined : name => { const p = d.pictures.find(p => p.name === name); if (p) { if (!urls.has(p.blob)) urls.set(p.blob, URL.createObjectURL(p.blob)); return { src: urls.get(p.blob), video: /^video/.test(p.blob.type) } } const f = d.up && files.find(f => f.path === `posts/${d.board}/${d.n}/${name}`); return f && { src: `https://raw.githubusercontent.com/${site.repo}/main/${f.path}`, video: /\.(mp4|webm)$/.test(name) } } })
const see = on => { body.classList.toggle('seeing', on); $('#paper').hidden = !on; $('#look').setAttribute('aria-pressed', on); if (on) draw(true) }
let side = matchMedia('(min-width: 1280px)').matches // 넓은 화면에서는 글을 열면 미리보기를 곁에 둔다
$('#look').onclick = () => { side = $('#paper').hidden; see(side) }
let drawing
const paint = () => {
  const doc = frame.contentDocument, set = (s, t) => { doc.querySelector(s).firstChild.data = t }; if (!now || kind() !== 'post' || !doc?.querySelector('.text')) return
  set('h1', now.title || '제목'); set('.lead', now.summary || ' '); set('time', now.date.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1년 $2월 $3일') || ' ')
  try { doc.querySelector('.text').innerHTML = render(now.body, pictures(now)) } catch (e) { doc.querySelector('.text').innerHTML = `<p><strong>${esc(e.message)}</strong></p>` }
}
const draw = at => { clearTimeout(drawing); if (!$('#paper').hidden) drawing = setTimeout(paint, at ? 0 : 160) }
frame.addEventListener('load', () => { frame.contentDocument.addEventListener('click', e => e.target.closest('a') && e.preventDefault()); paint() })
frame.srcdoc = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="${site.style}"><link rel="stylesheet" href="${site.base}write/font.css"><script src="${site.script}"><\/script></head><body class="post"><main><article><header><h1 class="title here"><span> </span><i class="dot"></i></h1><p class="lead"> </p><p class="when"><time> </time></p></header><div class="text"></div></article></main></body></html>`.replace('<h1 class="title here"><span> </span>', '<h1 class="title here"> ')

// ---------- 책 찾기 ----------
async function find() {
  const q = $('#query').value.trim(), note = $('#found-note'), ul = $('#found'); if (!q) return; ul.hidden = true; note.textContent = '찾는 중이에요.'
  try {
    const r = await fetch(`/api/book?${new URLSearchParams(/^https?:\/\//.test(q) ? { url: q } : { q })}`, { headers: local ? { 'x-write-key': secret() } : {} }), data = await r.json().catch(() => ({ error: '책 찾기를 쓸 수 없는 주소예요. 직접 적어 주세요.' })); if (data.error) throw new Error(data.error)
    if (!data.books.length) throw new Error('찾지 못했어요. 제목을 조금 바꿔 보거나 직접 적어 주세요.'); if (data.books.length === 1 && /^https?:/.test(q)) return choose(data.books[0])
    note.textContent = data.from === 'yes24' ? '책 정보는 예스24가 제공해요.' : ''; ul.replaceChildren(...data.books.map(b => { const li = document.createElement('li'); li.innerHTML = `<button type="button">${b.cover ? `<img src="${esc(b.cover)}" alt="" loading="lazy">` : '<i></i>'}<span><b>${esc(b.title)}</b>${esc([b.author, b.publisher].filter(Boolean).join(', '))}</span></button>`; li.firstChild.onclick = () => choose(b); return li })); ul.hidden = false
  } catch (e) { note.textContent = e.message }
}
const choose = b => { for (const k of ['title', 'author', 'publisher', 'isbn', 'cover', 'spine', 'link', 'from']) { if (b[k]) now[k] = b[k]; else if (!['title', 'author'].includes(k)) delete now[k] } $('#b-title').value = now.title; $('#b-author').value = now.author; $('#found').hidden = true; $('#found-note').textContent = '채웠어요. 한 문장만 적으면 돼요.'; touch(); $('#b-line').focus() }
$('#find').onclick = find; $('#query').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); find() } })

// ---------- 올리기 ----------
/** 누구나 보게 되므로, 전화번호나 메일처럼 보이는 글자를 먼저 알려 준다 */
const risky = text => [[/01[016789][- .]?\d{3,4}[- .]?\d{4}/, '전화번호처럼 보이는 숫자가 있어요.'], [/\d{6}[- ]?[1-4]\d{6}/, '주민등록번호처럼 보이는 숫자가 있어요.'], [new RegExp(`[\\w.+-]+@(?!${site.mail.split('@')[1].replace('.', '\\.')}\\b)[\\w-]+\\.[a-z]{2,}`, 'i'), '메일 주소가 들어 있어요.']].filter(([re]) => re.test(text)).map(([, why]) => why)
const work = async f => { if (busy) return; busy = true; arm(); try { await f() } catch (e) { say(e.message, true); if (e.status === 401) $('#key').click() } finally { busy = false; arm() } }
async function confirmOpen(d, text) { const why = risky(text), box = [para(d.up ? '고친 내용이 바로 공개돼요.' : '올리면 누구나 볼 수 있어요.')]; if (kind() === 'post') box.push(para('학생 이름이나 얼굴처럼 알려지면 안 되는 것이 없는지 한 번만 더 봐 주세요.')); if (why.length) { const ul = document.createElement('ul'); ul.append(...why.map(w => Object.assign(document.createElement('li'), { textContent: w }))); box.push(ul) } return ask(d.title, '올리기', box) }
$('#send').onclick = () => work(async () => {
  const d = now; if (!await ready()) return
  if (kind() === 'book') {
    if (!await confirmOpen(d, d.line + d.review)) return; say('올리는 중이에요'); const b = files.find(f => f.path === 'books.json'), latest = (await store.files()).find(f => f.path === 'books.json'); if (latest) shelf = JSON.parse(await store.text(latest.sha)); else if (!b) shelf = { books: [] }
    const id = d.up ? d.id.split('/')[1] : 'b' + Date.now().toString(36), book = Object.fromEntries(['title', 'author', 'publisher', 'line', 'review', 'read', 'rating', 'isbn', 'cover', 'spine', 'link', 'from'].map(k => [k, typeof d[k] === 'string' ? d[k].trim() : d[k]]).filter(([, v]) => v)); if (book.rating) book.rating = +book.rating
    const i = shelf.books.findIndex(b => b.id === id); i < 0 ? shelf.books.unshift({ id, ...book }) : shelf.books[i] = { id, ...book }
    const sha = await store.commit(`서재: ${book.title}`, new Map([['books.json', JSON.stringify(shelf, null, 2) + '\n']])); await done(d, 'books/' + id); watch(sha, site.home + '#library', '서재에 꽂았어요.'); return
  }
  check(d); render(d.body, pictures(d)); if (!await confirmOpen(d, d.title + d.summary + d.body)) return; say('올리는 중이에요'); files = await store.files()
  const free = !d.up && d.n && !files.some(f => f.path.startsWith(`posts/${d.board}/${d.n}/`)) // 지웠다 꺼낸 글은 있던 자리가 비어 있으면 그대로
  const n = d.up || free ? d.n : 1 + Math.max(0, ...files.map(f => +(f.path.match(new RegExp(`^posts/${d.board}/(\\d+)/`)) || [])[1] || 0)), dir = `posts/${d.board}/${n}/`, used = name => d.body.includes(name)
  const changes = new Map([[dir + 'post.md', compose({ ...d, updated: d.up && d.date !== today() ? today() : d.updated })], ...d.pictures.filter(p => used(p.name)).map(p => [dir + p.name, p.blob])]); for (const f of files) if (f.path.startsWith(dir) && !f.path.endsWith('/post.md') && !used(f.path.slice(dir.length))) changes.set(f.path, null)
  const sha = await store.commit(`${site.boards.find(b => b.id === d.board).name}: ${d.title}`, changes), url = `${site.base}${d.board}/${n}/`, what = d.up ? '고쳤어요.' : '올렸어요.'; remember({ sha, title: `‘${d.title}’ 글을`, what, url }); await done(d, `${d.board}/${n}`); watch(sha, url, what)
})
async function done(d, key) { await forget(d); await refresh(); now = null; await load(key) }
/** 사이트에 나타날 때까지 기다렸다가 알려 준다. 기다리는 동안에도 다른 글을 쓰고 올릴 수 있고, 새로 올린 것이 있으면 그것만 기다린다 */
let waiting = 0
async function watch(sha, url, text, undo) {
  const mine = ++waiting, tell = line => { say(line); if (undo) also('되돌리기', () => work(() => putBack(undo))) }; tell(`${text} ${undo ? '모두에게서 사라지기까지' : '모두에게 보이기까지'} 1분쯤 걸려요.`); const done = await until(site.base, sha, store); if (mine !== waiting) return
  if (!done) return say('올렸어요. 사이트에 보이기까지 조금 더 걸리고 있어요.'); settle(); if (undo) return tell('이제 모두에게서 사라졌어요.')
  say(`${esc(text)} <a href="${esc(url)}${url.includes('#') ? '' : '?' + sha.slice(0, 7)}" target="_blank" rel="noopener">보기</a>`, false, true)
}
async function putBack(record) { say('되돌리는 중이에요'); const sha = await restore(store, record), url = `${site.base}${record.key}/`; remember({ sha, title: `‘${record.title}’ 글을`, what: '되살렸어요.', url }); await refresh(); await load(record.key); watch(sha, url, '되살렸어요.') }
$('#away').onclick = $('#b-away').onclick = () => work(async () => {
  const d = now; if (!d.up) { if (!await ask('쓰던 글을 지울까요?', '지우기', [para('이 기기에 있던 글이 사라지고 되돌릴 수 없어요.', 'warn')])) return; await forget(d); $('#back').click(); return }
  if (!await ready()) return
  if (kind() === 'book') { if (!await ask('서재에서 이 책을 뺄까요?', '빼기', [para('쓴 글은 이 기기에 남겨 둘게요.')])) return; const f = (await store.files()).find(f => f.path === 'books.json'); shelf = JSON.parse(await store.text(f.sha)); shelf.books = shelf.books.filter(b => 'books/' + b.id !== d.id); const sha = await store.commit(`서재에서 뺌: ${d.title}`, new Map([['books.json', JSON.stringify(shelf, null, 2) + '\n']])); await keep({ ...d, id: fresh('books').id, up: false }); watch(sha, site.home + '#library', '책을 뺐어요.'); return }
  const title = posts.get(d.id)?.title || d.title; if (!await ask(`‘${title}’ 글을 지울까요?`, '지우기', [para('사이트에서 사라져요. 마음이 바뀌면 바로 되돌리거나, 나중에 목록의 ‘지운 글’에서 다시 꺼낼 수 있어요.'), ...(mine.has(d.id) ? [para('올리지 않은 고친 내용은 함께 사라져요.', 'warn')] : [])])) return
  say('지우는 중이에요'); const { sha, record } = await remove(store, d.id, title); remember({ sha, title: `‘${title}’ 글을`, what: '지웠어요.', hide: [d.id], undo: record }); await forget(d); $('#back').click(); await refresh(); watch(sha, '', '지웠어요.', record)
})
async function keep(d) { d.at = Date.now(); mine.set(d.id, d); await drafts.save(d); await refresh(); show(d) }

// ---------- 시작 ----------
for (const d of await drafts.all().catch(() => [])) mine.set(d.id, d); list()
const begin = () => join().then(jump).catch(e => say(e.message, true))
if (shared) { say(`글쓰기는 <a href="${site.home.replace(/\/$/, '')}${site.base}write/">놀이터 주소</a>에서 열어 주세요.`, true, true); $('#key').hidden = true }
else if (secret()) begin()
else { const me = await session(); $('#admin-way').hidden = !me.ready && !me.admin; if (me.admin) { server = true; begin() } else { jump(); say('처음 한 번만 이 기기에 열쇠를 넣으면 돼요.'); $('#key').classList.replace('quiet', 'main'); $('#key').textContent = '이 기기 등록' } }
