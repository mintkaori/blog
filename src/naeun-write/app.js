// 나은이의 글쓰기: 독서감상문과 그림을 쓰고 올리고, 좋아하는 것과 놀이 상자를 담고 뺀다. '모두'는 글방 저장소(공개), '우리 가족만'은 비공개 저장소로 간다.
// 쓰는 중인 것은 이 기기에만 있다. 부품은 어른의 글쓰기와 함께 쓴다.
import { drafts } from '../../write/drafts.js'
import { storage } from '../../write/github.js'
import { loginUrl, signOut, signedIn, via } from '../../write/admin.js'
import { check, compose, parse } from '../../write/head.js'
import { apply, clean } from './likes.js'

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], site = JSON.parse($('#site').textContent), body = document.body
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const local = location.hostname === '127.0.0.1', shared = location.origin === site.origin
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') }
const nice = d => { const [y, m, n] = String(d).split('-').map(Number); return n ? `${m}월 ${n}일` : '' }
const ALBUMS = ['그림', '만들기', '사진']
let server = false, pub, fam, pubOk = false, famOk = false, items = [], mine = new Map(), now = null, busy = false, likes = { all: { links: [] }, family: { links: [] } }, catalog = null

// ---------- 알림 ----------
const say = (text, bad, html) => { const p = $('#state'); p.classList.toggle('bad', !!bad); html ? p.innerHTML = text : p.textContent = text }
const para = (t, c) => Object.assign(document.createElement('p'), { textContent: t, className: c || '' })
const ask = (title, yes, inside = []) => new Promise(done => { const d = $('#sure'); d.querySelector('h2').textContent = title; d.querySelector('[value=yes]').textContent = yes; d.querySelector('.why').replaceChildren(...inside); d.returnValue = ''; d.showModal(); d.onclose = () => done(d.returnValue === 'yes') })

// ---------- 열쇠: 한 번 넣은 기기에서는 다시 묻지 않는다 ----------
// 열쇠 창은 두 때에만 연다. 넣은 적이 없는 기기에서 올릴 때, 그리고 GitHub가 그 열쇠를 물리쳤을 때(401: 기간이 지났거나 지운 열쇠).
// 확인이 늦거나 인터넷이 끊긴 것은 열쇠 탓이 아니므로 기다리거나 다시 잇는다.
const KEY = 'mint-write-key', secret = () => local ? location.hash.slice(1) || sessionStorage.getItem(KEY) : localStorage.getItem(KEY)
const can = who => who === 'all' ? pubOk : famOk, CANNOT = { all: '이 열쇠로는 ‘모두’에 올릴 수 없어요. 열쇠를 만들 때 blog도 골라야 해요.', family: '이 열쇠로는 ‘우리 가족만’ 저장소를 열 수 없어요. 열쇠를 만들 때 naeun-family도 골라 주세요.' }
/** 이 열쇠로 쓸 수 있는 저장소인가. 고르지 않은 저장소면 false이고, 물리친 열쇠와 끊긴 인터넷은 그대로 던진다 */
const writable = store => store.hello().then(() => true, e => { if (e.status === 403 || e.status === 404) return false; throw e })
async function enter(key, keep) {
  const a = storage({ repo: site.repo, key, local: local ? '/gh' : server && via('gh') }), b = storage({ repo: site.family, key, local: local ? '/ghf' : server && via('ghf') })
  const [all, family] = await Promise.all([writable(a), writable(b)]); if (!all && !family) throw new Error('이 열쇠로는 올릴 수 없어요. 열쇠를 만들 때 blog와 naeun-family를 골라 주세요.')
  pub = a; fam = b; pubOk = all; famOk = family
  if (local) { sessionStorage.setItem(KEY, key); history.replaceState(null, '', location.pathname) } else if (keep) { localStorage.setItem(KEY, key); navigator.storage?.persist?.().catch(() => 0) }
  $('#key').classList.replace('main', 'quiet'); $('#key').textContent = local ? '내 컴퓨터' : server ? '로그아웃' : '열쇠 있음'; $('#key').disabled = local
  if (server) $('#key').onclick = async () => { await signOut(); location.reload() }
  if (!can(likeWho)) likeWho = famOk ? 'family' : 'all'
  likeButtons(); if (now) whoButtons(); await refresh(); if (!famOk) say(CANNOT.family, true)
}
let joining = null
/** 저장해 둔 열쇠(없으면 관리자 로그인)로 잇는다. 이미 이어졌으면 바로, 잇는 중이면 그것을 기다리고, 끊겼었으면 다시 잇는다. 둘 다 없는 기기면 false */
const join = () => pub ? Promise.resolve(true) : joining ??= (async () => {
  const key = secret()
  if (key) try { say('열쇠를 확인하는 중이에요'); await enter(key, false); return true } catch (e) { if (e.status !== 401 || !await signedIn()) throw e }
  else if (!await signedIn()) return false
  server = true; await enter('', false); return true
})().finally(() => { joining = null })
const askKey = (why = '') => { $('#keys-note').textContent = why; $('#secret').value = ''; $('#forget').hidden = !localStorage.getItem(KEY); $('#keys').showModal() }
$('#login').href = loginUrl()
$('#make').href = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: '나은이의 놀이터', description: '나은이의 감상문과 그림 올리기', target_name: site.repo.split('/')[0], expires_in: '365', contents: 'write' })}`
$('#key').onclick = () => askKey()
$('#keys [data-close]').onclick = () => $('#keys').close()
$('#forget').onclick = () => { localStorage.removeItem(KEY); location.reload() }
$('#keep').onclick = async () => { const key = $('#secret').value.trim(); if (!key) return; $('#keep').disabled = true; try { await enter(key, true); $('#secret').value = ''; $('#keys').close() } catch (e) { $('#keys-note').textContent = e.message } finally { $('#keep').disabled = false } }

// ---------- 저장소에 있는 것 ----------
const WHERE = { all: { dir: 'naeun/', store: () => pub, name: '모두' }, family: { dir: '', store: () => fam, name: '우리 가족만' } }
async function refresh() {
  say('불러오는 중이에요'); const seen = new Map(); try { for (const i of await (await fetch(`${site.base}naeun/write/index.json?${Date.now()}`, { cache: 'no-store' })).json()) seen.set(i.sha, i) } catch {}
  const found = []
  for (const who of famOk ? ['all', 'family'] : ['all']) {
    const w = WHERE[who], files = await w.store().files().catch(e => { if (can(who)) throw e; return [] }); w.files = files
    for (const f of files) {
      const m = f.path.match(new RegExp(`^${w.dir}(books|gallery)/(\\d+)/(post|item)\\.md$`)); if (!m) continue
      let head = seen.get(f.sha); if (!head) try { head = parse(await w.store().text(f.sha)) } catch { head = { title: '(읽지 못한 것)', date: '' } }
      found.push({ who, kind: m[1] === 'books' ? 'book' : 'art', n: +m[2], sha: f.sha, title: head.title || head.book || '제목 없음', date: head.date || '', key: `${who}/${m[1]}/${m[2]}` })
    }
  }
  for (const who of famOk ? ['all', 'family'] : ['all']) { const w = WHERE[who], f = w.files.find(x => x.path === LIKES[who]); try { likes[who] = f ? clean(JSON.parse(await w.store().text(f.sha))) : { links: [] } } catch { likes[who] = { links: [] } } }
  items = found.sort((a, b) => b.date.localeCompare(a.date) || b.n - a.n); say(''); list(); drawLikes(); allApps().then(c => { catalog = c || catalog; toys() })
}
function list() {
  for (const [kind, ul] of [['book', '#my-books'], ['art', '#my-art']]) {
    const up = items.filter(i => i.kind === kind), own = [...mine.values()].filter(d => d.kind === kind && !d.up).sort((a, b) => b.at - a.at)
    const row = (key, title, mark, who) => `<li><button type="button" data-key="${esc(key)}"><b>${esc(title) || '제목 없음'}</b><i class="${who}">${esc(mark)}</i></button><button type="button" class="x" data-erase="${esc(key)}" aria-label="${esc(title || '제목 없음')} 지우기">지우기</button></li>`
    $(ul).innerHTML = [...own.map(d => row(d.id, d.title || d.book, '쓰는 중', 'draft')), ...up.map(i => row(i.key, i.title, (mine.has(i.key) ? '고치는 중 · ' : '') + WHERE[i.who].name, i.who))].join('') || `<li class="none">${kind === 'book' ? '아직 감상문이 없어요.' : '아직 그림이 없어요.'}</li>`
  }
  for (const b of $$('.mine [data-key]')) b.onclick = () => load(b.dataset.key)
  for (const b of $$('.mine [data-erase]')) b.onclick = () => work(() => erase(b.dataset.erase))
}

// ---------- 쓰는 중인 것 ----------
const fresh = kind => ({ id: `naeun-${kind}/new-${Date.now().toString(36)}`, kind, who: 'family', date: today(), title: '', summary: '', at: Date.now(), ...(kind === 'book' ? { book: '', author: '', rating: 0, body: '', cover: null } : { album: '그림', pics: [] }) })
async function load(key) {
  if (mine.has(key)) return show(mine.get(key)); const i = items.find(x => x.key === key); if (!i) return
  try {
    say('여는 중이에요'); const w = WHERE[i.who], dir = `${w.dir}${i.kind === 'book' ? 'books' : 'gallery'}/${i.n}/`, p = parse(await w.store().text(i.sha))
    const files = w.files.filter(f => f.path.startsWith(dir) && /\.(webp|jpe?g|png|avif)$/i.test(f.path)).map(f => ({ name: f.path.slice(dir.length), sha: f.sha }))
    const d = { id: key, kind: i.kind, who: i.who, n: i.n, up: true, at: 0, date: p.date, title: p.title, summary: p.summary }
    if (i.kind === 'book') Object.assign(d, { book: p.book || '', author: p.author || '', rating: +p.rating || 0, body: p.body, link: p.link || '', cover: p.cover ? (files.find(f => f.name === p.cover) || p.cover) : null, extra: files.filter(f => f.name !== p.cover) })
    else Object.assign(d, { album: p.album || '그림', pics: files })
    say(''); show(d)
  } catch (e) { say(e.message, true) }
}
let saving
const touch = () => { if (!now) return; now.at = Date.now(); mine.set(now.id, now); clearTimeout(saving); const d = now; saving = setTimeout(async () => { try { await drafts.save(d); if (now === d) say('이 기기에 저장했어요') } catch { say('이 기기에 저장하지 못했어요.', true) } list() }, 500); arm() }
const FIELDS = { book: { book: '#b-book', author: '#b-author', title: '#b-title', summary: '#b-summary', body: '#b-body' }, art: { title: '#a-title', summary: '#a-note' } }
function show(d) {
  now = d; body.classList.add('editing'); $('#home').hidden = true; $('#back').hidden = false; $('#book').hidden = d.kind !== 'book'; $('#art').hidden = d.kind !== 'art'; $('#who').hidden = false
  for (const [k, s] of Object.entries(FIELDS[d.kind])) $(s).value = d[k] ?? ''
  $('#date').value = d.date; whoButtons(); $('#away').textContent = d.up ? '이것 지우기' : '쓰던 것 지우기'
  if (d.kind === 'book') { stars(); cover(); $('#found').hidden = true; $('#found-note').textContent = ''; $('#query').value = '' } else { thumbs(); albums() }
  arm(); scrollTo(0, 0)
}
for (const [kind, set] of Object.entries(FIELDS)) for (const [k, s] of Object.entries(set)) $(s).addEventListener('input', () => { if (now?.kind === kind) { now[k] = $(s).value; touch() } })
$('#date').oninput = () => { if (now) { now.date = $('#date').value; touch() } }
// 이 열쇠로 할 수 없는 쪽은 흐리게 두고, 누르면 까닭을 알려 준다
const whoButtons = () => { for (const b of $$('[data-who]')) { b.setAttribute('aria-pressed', b.dataset.who === now.who); b.setAttribute('aria-disabled', !!pub && !can(b.dataset.who)) } }
for (const b of $$('[data-who]')) b.onclick = () => { if (!now) return; if (pub && !can(b.dataset.who)) return say(CANNOT[b.dataset.who], true); if (now.up && !now.from) now.from = now.who; now.who = b.dataset.who; whoButtons(); touch() } // 보는 사람을 바꾸면 올릴 때 옮긴다
const arm = () => { const ok = now && (now.kind === 'book' ? (now.book || now.title).trim() && now.body.trim() : now.pics.length && now.title.trim()); $('#send').disabled = busy || !ok }
$('#back').onclick = () => { now = null; body.classList.remove('editing'); $('#home').hidden = false; $('#back').hidden = true; $('#book').hidden = $('#art').hidden = $('#who').hidden = true; arm(); list() }
for (const b of $$('[data-new]')) b.onclick = () => { show(fresh(b.dataset.new)); $(b.dataset.new === 'book' ? '#query' : '#pics').focus() }

// ---------- 감상문: 별점, 표지, 생각 꺼내기 ----------
function stars() { const box = $('.stars'); box.innerHTML = [1, 2, 3, 4, 5].map(i => `<button type="button" role="radio" aria-checked="${now.rating === i}" aria-label="별 ${i}개" class="${i <= now.rating ? 'on' : ''}">★</button>`).join(''); [...box.children].forEach((b, i) => { b.onclick = () => { now.rating = now.rating === i + 1 ? 0 : i + 1; stars(); touch() } }) }
const urls = new Map(), seeImg = async (x, who) => { if (!x) return ''; if (typeof x === 'string') return x; if (x.blob) { if (!urls.has(x.blob)) urls.set(x.blob, URL.createObjectURL(x.blob)); return urls.get(x.blob) } if (x.sha) { x.blob = await WHERE[who].store().blob(x.sha); return seeImg(x) } return '' }
async function cover() { const src = await seeImg(now.cover, now.who).catch(() => ''); $('#cover-img').hidden = !src; if (src) $('#cover-img').src = src; $('#cover-hint').hidden = !!src }
$('#cover').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f || !now) return; try { const { blob, ext } = await shrink(f, 1400); now.cover = { name: `cover.${ext}`, blob }; await cover(); touch() } catch (er) { say(er.message, true) } }
for (const b of $$('[data-seed]')) { b.addEventListener('mousedown', e => e.preventDefault()); b.onclick = () => { const a = $('#b-body'), at = a.selectionEnd, before = a.value.slice(0, at), gap = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'; a.focus(); a.setRangeText(gap + b.dataset.seed, at, at, 'end'); a.dispatchEvent(new Event('input')) } }

// 책 찾기: 제목이면 예스24에서, 서점의 책 주소면 그 쪽에서
async function find() {
  const q = $('#query').value.trim(), note = $('#found-note'), ul = $('#found'); if (!q) return; ul.hidden = true; note.textContent = '찾는 중이에요.'
  try {
    const r = await fetch(`/api/book?${new URLSearchParams(/^https?:\/\//.test(q) ? { url: q } : { q })}`, { headers: local ? { 'x-write-key': secret() } : {} }), data = await r.json().catch(() => ({ error: '책 찾기를 쓸 수 없어요. 직접 적어 주세요.' })); if (data.error) throw new Error(data.error)
    if (!data.books.length) throw new Error('찾지 못했어요. 직접 적어 주세요.'); if (data.books.length === 1) return choose(data.books[0])
    ul.replaceChildren(...data.books.map(b => { const li = document.createElement('li'); li.innerHTML = `<button type="button">${b.cover ? `<img src="${esc(b.cover)}" alt="" loading="lazy">` : '<i></i>'}<span><b>${esc(b.title)}</b>${esc(b.author)}</span></button>`; li.firstChild.onclick = () => choose(b); return li })); ul.hidden = false; note.textContent = data.from === 'yes24' ? '책 정보는 예스24가 알려 줘요.' : ''
  } catch (e) { note.textContent = e.message }
}
const choose = b => { now.book = b.title; now.author = b.author || ''; now.link = b.link || ''; if (b.cover && !now.cover) now.cover = b.cover; $('#b-book').value = now.book; $('#b-author').value = now.author; $('#found').hidden = true; $('#found-note').textContent = '채웠어요!'; cover(); touch(); $('#b-summary').focus() }
$('#find').onclick = find; $('#query').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); find() } })

// ---------- 그림: 고르고, 빼고, 앨범 ----------
async function shrink(file, max = 2000) {
  if (!/^image\//.test(file.type)) throw new Error('그림이나 사진만 넣을 수 있어요.')
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('이 사진은 열 수 없어요.') }), k = Math.min(1, max / Math.max(b.width, b.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * k), height: Math.round(b.height * k) })
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); const out = type => new Promise(ok => c.toBlob(ok, type, .88)); let blob = await out('image/webp'); if (blob?.type !== 'image/webp') blob = await out('image/jpeg'); return { blob, ext: blob.type === 'image/webp' ? 'webp' : 'jpg' }
}
$('#pics').onchange = async e => { const list = [...e.target.files]; e.target.value = ''; if (!now || now.kind !== 'art') return; for (const f of list) try { const { blob, ext } = await shrink(f); now.pics.push({ name: `p${Date.now().toString(36)}${now.pics.length}.${ext}`, blob }) } catch (er) { say(er.message, true) } if (!now.title && list[0]) { now.title = list[0].name.replace(/\.[^.]+$/, '').replace(/^(IMG|DSC|PXL|KakaoTalk)[_\- ]?\d.*$/i, ''); $('#a-title').value = now.title } thumbs(); touch() }
async function thumbs() {
  const d = now, ul = $('#thumbs'); ul.innerHTML = d.pics.map((p, i) => `<li${i ? '' : ' class="first"'}><img alt="" data-i="${i}"><button type="button" data-out="${i}" aria-label="${i + 1}번째 그림 빼기">×</button>${i ? '' : '<span>대표</span>'}</li>`).join('')
  for (const b of ul.querySelectorAll('[data-out]')) b.onclick = () => { d.pics.splice(+b.dataset.out, 1); thumbs(); touch() }
  for (const img of ul.querySelectorAll('img')) seeImg(d.pics[+img.dataset.i], d.who).then(src => { img.src = src }).catch(() => 0)
}
function albums() {
  const all = [...new Set([...ALBUMS, ...items.filter(i => i.kind === 'art').map(i => i.album).filter(Boolean), now.album])], box = $('.albums')
  box.innerHTML = all.map(a => `<button type="button" role="radio" aria-checked="${a === now.album}">${esc(a)}</button>`).join('') + '<input id="new-album" placeholder="+ 새 앨범" aria-label="새 앨범 이름" maxlength="20">'
  for (const b of box.querySelectorAll('button')) b.onclick = () => { now.album = b.textContent; albums(); touch() }
  $('#new-album').onchange = e => { const v = e.target.value.trim(); if (v) { now.album = v; albums(); touch() } }
}

// ---------- 올리기 ----------
const risky = t => [[/01[016789][- .]?\d{3,4}[- .]?\d{4}/, '전화번호처럼 보이는 숫자가 있어요.'], [/\d{6}[- ]?[1-4]\d{6}/, '주민등록번호처럼 보이는 숫자가 있어요.'], [/[\w.+-]+@[\w-]+\.[a-z]{2,}/i, '메일 주소가 있어요.'], [/[가-힣](초등학교|중학교|고등학교)|[가-힣]{2,}초(?=$|[\s,.!?을를에의와과도])|\d+\s*학년\s*\d+\s*반|아파트|\d+\s*동\s*\d+\s*호|번지/, '학교 이름이나 사는 곳처럼 보이는 말이 있어요.']].filter(([re]) => re.test(t)).map(([, w]) => w)
const work = async f => { if (busy) return; busy = true; arm(); try { await f() } catch (e) { say(e.message, true); if (e.status === 401) server ? $('#key').click() : askKey(e.message) } finally { busy = false; arm() } }
let watching
async function watch(sha, url) { const me = watching = {}; for (let i = 0; i < 60; i++) { if (watching !== me) return; say('사이트에 거는 중이에요. 30초쯤 걸려요.'); await new Promise(r => setTimeout(r, 4000)); try { if ((await (await fetch(`${site.base}version.txt?${Date.now()}`, { cache: 'no-store' })).text()).trim() === sha && watching === me) return say(`걸었어요! <a href="${url}" target="_blank" rel="noopener">보러 가기</a>`, false, true) } catch {} } if (watching === me) say('올렸어요. 사이트에 보이기까지 조금 더 걸려요.') }
const next = (w, folder) => 1 + Math.max(0, ...w.files.map(f => +(f.path.match(new RegExp(`^${w.dir}${folder}/(\\d+)/`)) || [])[1] || 0))
$('#send').onclick = () => work(async () => {
  const d = now; if (!await join()) return askKey(); if (!can(d.who)) return say(CANNOT[d.who], true)
  const w = WHERE[d.who], store = w.store(), folder = d.kind === 'book' ? 'books' : 'gallery'
  const text = [d.title, d.summary, d.body || '', d.book || ''].join(' '), why = risky(text)
  if (d.who === 'all') { const box = [para('‘모두’로 올리면 누구나 볼 수 있어요.'), para('얼굴이 나온 사진, 학교 이름, 사는 곳이 없는지 어른과 함께 한 번 봐요.')]; if (why.length) { const ul = document.createElement('ul'); ul.append(...why.map(t => Object.assign(document.createElement('li'), { textContent: t }))); box.push(ul) } if (!await ask(d.title || d.book || '올리기', '모두에게 올리기', box)) return }
  say('올리는 중이에요'); w.files = await store.files()
  const moved = d.up && d.from && d.from !== d.who, same = d.up && !moved, n = same ? d.n : next(w, folder), dir = `${w.dir}${folder}/${n}/`, changes = new Map()
  if (d.kind === 'book') {
    if (d.cover?.sha && !d.cover.blob) d.cover.blob = await WHERE[d.from || d.who].store().blob(d.cover.sha)
    const coverName = d.cover && typeof d.cover === 'object' ? d.cover.name : typeof d.cover === 'string' ? d.cover : ''
    const post = { title: d.title.trim(), date: d.date, summary: d.summary, book: d.book, author: d.author, rating: d.rating ? String(d.rating) : '', cover: coverName, link: d.link, body: d.body }
    check({ ...post, title: post.title || `${d.book}을 읽고` }); changes.set(dir + 'post.md', compose(post)); if (d.cover?.blob && (!same || !d.cover.sha)) changes.set(dir + d.cover.name, d.cover.blob)
  } else {
    check(d); changes.set(dir + 'item.md', compose({ title: d.title, date: d.date, summary: d.summary, album: d.album, body: '' }))
    for (const p of d.pics) { if (p.sha && same) continue; if (!p.blob) p.blob = await WHERE[d.from || d.who].store().blob(p.sha); changes.set(dir + p.name, p.blob) }
    if (same) for (const f of w.files) if (f.path.startsWith(dir) && /\.(webp|jpe?g|png|avif)$/i.test(f.path) && !d.pics.some(p => dir + p.name === f.path)) changes.set(f.path, null)
  }
  const sha = await store.commit(`나은이의 ${d.kind === 'book' ? '감상문' : '그림'}: ${d.title || d.book}`, changes)
  if (moved) { const o = WHERE[d.from], of = await o.store().files(), odir = `${o.dir}${folder}/${d.n}/`; await o.store().commit(`옮김: ${d.title || d.book}`, new Map(of.filter(f => f.path.startsWith(odir)).map(f => [f.path, null]))) }
  clearTimeout(saving); mine.delete(d.id); await drafts.drop(d.id); await refresh(); $('#back').click()
  const room = d.kind === 'book' ? 'books' : 'gallery'; if (d.who === 'all') await watch(sha, `/naeun/#${room}`); else say(`우리 가족 놀이터에 걸었어요! <a href="/naeun/#${room}" target="_blank" rel="noopener">보러 가기</a>`, false, true)
})
$('#away').onclick = () => work(async () => { clearTimeout(saving); if (await erase(now.id)) $('#back').click() })

/** 감상문이나 그림 하나를 지운다. 쓰던 것이면 이 기기에서만, 올린 것이면 저장소에서 */
async function erase(key) {
  const i = items.find(x => x.key === key), d = mine.get(key) || (now?.id === key ? now : null), title = i?.title || d?.title || d?.book || '제목 없음'
  if (!i) { if (!await ask('쓰던 것을 지울까요?', '지우기', [para(`‘${title}’`, 'pick'), para('되돌릴 수 없어요.')])) return false; mine.delete(key); await drafts.drop(key).catch(() => 0); list(); say('지웠어요.'); return true }
  if (!await ask('정말 지울까요?', '지우기', [para(`‘${title}’`, 'pick'), para(`${WHERE[i.who].name}에서 사라져요. 되돌릴 수 없어요.`)])) return false
  const w = WHERE[i.who], files = await w.store().files(), dir = `${w.dir}${i.kind === 'book' ? 'books' : 'gallery'}/${i.n}/`
  say('지우는 중이에요'); await w.store().commit(`지움: ${title}`, new Map(files.filter(f => f.path.startsWith(dir)).map(f => [f.path, null])))
  mine.delete(key); await drafts.drop(key).catch(() => 0); await refresh(); say('지웠어요.'); return true
}

// ---------- 좋아하는 것: 주소를 붙여 넣어 담고, 누르면 뺀다 ----------
const LIKES = { all: 'naeun/likes.json', family: 'likes.json' }
let likeWho = 'family'
async function saveLikes(who, op, message) {
  const w = WHERE[who], store = w.store(); w.files = await store.files(); const f = w.files.find(x => x.path === LIKES[who])
  const next = apply(f ? JSON.parse(await store.text(f.sha)) : { links: [] }, op), sha = await store.commit(message, new Map([[LIKES[who], JSON.stringify(next, null, 1) + '\n']]))
  likes[who] = next; return sha
}
function drawLikes() {
  const rows = ['all', 'family'].flatMap(who => (likes[who]?.links || []).map(l => ({ ...l, who }))), ul = $('#my-likes')
  ul.innerHTML = rows.map((l, i) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${l.image ? `<img class="${l.kind === 'video' ? 'still' : 'face'}" src="${esc(l.image)}" alt="" referrerpolicy="no-referrer">` : `<span class="face blank" aria-hidden="true">${esc([...l.title][0])}</span>`}<b>${esc(l.title)}</b></a><button type="button" class="badge ${l.who}" data-move="${i}" aria-label="${esc(l.title)}: 지금은 ${WHERE[l.who].name}. 눌러서 바꾸기">${WHERE[l.who].name}</button><button type="button" class="x" data-drop="${i}" aria-label="${esc(l.title)} 빼기">빼기</button></li>`).join('') || '<li class="none">아직 담은 것이 없어요. 좋아하는 채널의 주소를 붙여 넣어 봐요.</li>'
  for (const b of ul.querySelectorAll('[data-drop]')) b.onclick = () => work(async () => {
    const l = rows[+b.dataset.drop]; if (!await ask('빼 볼까요?', '빼기', [para(`‘${l.title}’`, 'pick'), para(`${WHERE[l.who].name}의 좋아하는 것에서 빠져요.`)])) return
    say('빼는 중이에요'); const sha = await saveLikes(l.who, { del: l.url }, `좋아하는 것에서 뺌: ${l.title}`); drawLikes(); if (l.who === 'all') watch(sha, '/naeun/#toys'); else say('뺐어요.')
  })
  for (const b of ul.querySelectorAll('[data-move]')) b.onclick = () => work(async () => {
    const l = rows[+b.dataset.move], to = l.who === 'all' ? 'family' : 'all'; for (const who of [l.who, to]) if (!can(who)) return say(CANNOT[who], true)
    if (to === 'all' && !await ask('모두에게 보일까요?', '모두에게 보이기', [para(`‘${l.title}’`, 'pick'), para('‘모두’로 바꾸면 누구나 볼 수 있어요.')])) return
    const { who, ...item } = l; say('옮기는 중이에요'); const sha = await saveLikes(to, { add: item }, `좋아하는 것: ${l.title}`); const sha2 = await saveLikes(who, { del: l.url }, `옮김: ${l.title}`); drawLikes(); watch(who === 'all' ? sha2 : sha, '/naeun/#toys')
  })
}
const likeButtons = () => { for (const b of $$('[data-like-who]')) { b.setAttribute('aria-pressed', b.dataset.likeWho === likeWho); b.setAttribute('aria-disabled', !!pub && !can(b.dataset.likeWho)) } }
for (const b of $$('[data-like-who]')) b.onclick = () => { if (pub && !can(b.dataset.likeWho)) return say(CANNOT[b.dataset.likeWho], true); likeWho = b.dataset.likeWho; likeButtons() }
/** 유튜브가 아닌 곳은 이름을 직접 적는다 */
const askName = async url => { const i = Object.assign(document.createElement('input'), { maxLength: 80, placeholder: '이름' }); i.setAttribute('aria-label', '이름'); i.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#sure').close('yes') } }; setTimeout(() => i.focus(), 50); return await ask('이름을 적어 주세요', '담기', [para(url, 'tip'), i]) ? i.value.trim() : '' }
$('#like-add').onsubmit = e => { e.preventDefault(); work(async () => {
  const address = $('#like-url').value.trim(); if (!address) return $('#like-url').focus()
  if (!await join()) return askKey(); say('알아보는 중이에요')
  const r = await fetch(`/api/link?${new URLSearchParams({ url: address })}`, { headers: local ? { 'x-write-key': secret() } : {} }), d = await r.json().catch(() => ({ error: '지금은 알아 올 수 없어요. 잠시 뒤에 다시 해 봐요.' })); if (d.error) throw new Error(d.error)
  const title = d.title || await askName(d.url); if (!title) return say('')
  const item = { kind: d.kind, title, url: d.url, ...(d.image ? { image: d.image } : {}), ...(d.by ? { by: d.by } : {}), date: today() }
  if (likeWho === 'all') { const why = risky(title); if (!await ask(title, '모두에게 담기', [para('‘모두’로 담으면 누구나 볼 수 있어요.'), ...why.map(t => para(t, 'warn'))])) return say('') }
  say('담는 중이에요'); const sha = await saveLikes(likeWho, { add: item }, `좋아하는 것: ${title}`); $('#like-url').value = ''; drawLikes()
  if (likeWho === 'all') watch(sha, '/naeun/#toys'); else say(`담았어요! <a href="/naeun/#toys" target="_blank" rel="noopener">보러 가기</a>`, false, true)
}) }

// ---------- 놀이 상자: 민트쌤이 만든 앱을 눌러 넣고 뺀다. 새로 나온 앱은 저절로 들어 있다(likes.js의 toyBox) ----------
/** 고를 수 있는 앱: 놀이터를 배포할 때 적은 목록(apps.json)과, 배포하지 않고 사이트에서 고친 목록(rooms.json) 가운데 새것 */
async function allApps() {
  const get = u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null), time = d => Date.parse(d?.saved) || 0
  const [baked, rooms] = await Promise.all([get('/naeun/apps.json'), get(site.base + 'rooms.json')]); if (!baked?.apps?.length) return null
  const apps = time(rooms?.apps) > time(baked) ? rooms.apps.apps.map(a => ({ id: a.id, title: a.title, icon: a.iconUrl || `/icons/${a.id}.webp` })) : baked.apps, ids = apps.map(a => a.id)
  return { apps, ids, first: { toys: baked.chosen || [], seen: baked.seen } }
}
function toys() {
  const part = $('#toys-part'), ul = $('#my-toys'); part.hidden = !catalog || !pubOk; if (part.hidden) return
  const on = chosen(); ul.innerHTML = catalog.apps.map(a => `<li><button type="button" data-toy="${esc(a.id)}" aria-pressed="${on.includes(a.id)}"><img src="${esc(a.icon)}" alt="" width="52" height="52" loading="lazy"><span>${esc(a.title)}</span></button></li>`).join('')
  for (const b of ul.querySelectorAll('[data-toy]')) b.onclick = () => { const put = b.getAttribute('aria-pressed') !== 'true'; turned.set(b.dataset.toy, put); b.setAttribute('aria-pressed', put); queueToys() }
}
const turned = new Map(), change = turn => ({ turn, apps: catalog.ids, first: catalog.first }), chosen = () => apply(likes.all, change(turned)).toys // turned: 눌렀지만 아직 올리지 않은 것
let toyTimer
const queueToys = () => { clearTimeout(toyTimer); say('놀이 상자를 바꾸고 있어요'); toyTimer = setTimeout(() => { if (busy) return queueToys(); work(async () => {
  const sent = new Map(turned); if (!sent.size) return; const sha = await saveLikes('all', change(sent), '놀이 상자를 바꿈')
  for (const [id, put] of sent) if (turned.get(id) === put) turned.delete(id)
  toys(); watch(sha, '/naeun/#toys')
}) }, 1200) }

// ---------- 시작 ----------
for (const d of await drafts.all().catch(() => [])) if (/^(naeun-|all\/|family\/)/.test(d.id)) mine.set(d.id, d)
list()
if (shared) { say(`글쓰기는 <a href="${site.home}naeun/write/">놀이터 주소</a>에서 열어 주세요.`, true, true); $('#key').hidden = true }
else {
  const begin = () => join().then(ok => { if (ok) return; say(`<a href="${esc(loginUrl())}">어른이 관리자로 로그인</a>하거나, 처음 한 번만 열쇠를 넣어 주세요.`, false, true); $('#key').classList.replace('quiet', 'main') }, e => say(e.message, true))
  if (secret()) $('#key').textContent = '열쇠 있음'; begin()
  // 끊겼던 인터넷이 돌아오거나 이 화면으로 돌아오면 저절로 다시 잇는다
  for (const type of ['online', 'visibilitychange']) addEventListener(type, () => { if (!document.hidden && !pub && !busy && secret()) begin() })
}
