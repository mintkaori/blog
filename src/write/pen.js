// 민트쌤 기기에서만: 글방 화면에 새 글·고치기·지우기를 붙인다. site.js가 이 기기에 표시(mint-owner)가 있을 때만 부른다.
// 손님에게는 이 파일도, 단추도 가지 않는다. 글을 쓰고 고치는 화면은 /blog/write/ 하나다.
import { drafts } from './drafts.js'
import { connect } from './key.js'
import { pending, remember, settle, until } from './live.js'
import { remove, restore } from './posts.js'

// 저장소 이름은 쪽에 적혀 있고(build.mjs), 글방의 주소는 이 파일이 놓인 자리에서 안다
const { repo } = document.querySelector('script[data-pen]').dataset, desk = new URL('./', import.meta.url).pathname, base = desk.slice(0, -'write/'.length)
const $ = (s, at = document) => at.querySelector(s), $$ = (s, at = document) => [...at.querySelectorAll(s)]
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n }
const keyOf = href => new URL(href, location.href).pathname.slice(base.length).match(/^(\w+)\/(\d+)\/$/)?.slice(1).join('/')
const here = location.pathname.slice(base.length), board = here.match(/^(\w+)\/$/)?.[1], post = keyOf(location.href)

// ---------- 묻는 창과 아래쪽 알림 ----------
const ask = (title, yes, text) => new Promise(done => {
  const d = el('dialog', { className: 'pen-ask' }, el('form', { method: 'dialog' }, el('h2', { textContent: title }), el('p', { textContent: text }), el('div', { className: 'row' }, el('button', { value: 'no', textContent: '그만두기' }), el('button', { value: 'yes', className: 'yes', textContent: yes }))))
  d.onclose = () => { done(d.returnValue === 'yes'); d.remove() }; document.body.append(d); d.showModal()
})
const bar = el('p', { className: 'pen-live', hidden: true }); bar.setAttribute('role', 'status'); document.body.append(bar)
const say = (text, ...more) => { bar.hidden = !text; bar.replaceChildren(text, ...more) }
const button = (text, act) => el('button', { type: 'button', textContent: text, onclick: act })

let store; const open = async () => { store ??= await connect(repo); if (!store) throw new Error('이 기기에 열쇠가 없어요. 글쓰기에서 먼저 넣어 주세요.'); return store }
const fail = e => say(e.message, ' ', el('a', { href: desk, textContent: '글쓰기 열기' }))

// ---------- 방금 올리거나 지운 것이 나타날 때까지 ----------
async function follow() {
  const p = pending(); if (!p) return
  for (const key of p.hide || []) for (const a of $$('.list h3 a')) if (keyOf(a.href) === key) a.closest('article').remove()
  const undo = p.undo && button('되돌리기', () => back(p.undo))
  say(`${p.title} ${p.what} ${undo ? '모두에게서 사라지기까지' : '모두에게 보이기까지'} 1분쯤 걸려요.`, undo)
  const done = await until(base, p.sha, await open().catch(() => null)); if (pending()?.sha !== p.sha) return
  if (!done) return say('올렸어요. 사이트에 보이기까지 조금 더 걸리고 있어요.')
  settle()
  // 보고 있는 쪽이 바뀐 글의 쪽이거나 목록이면 새로 읽는다. 다른 쪽에 있으면 알리기만 한다
  if (!p.undo && (!post || p.url === location.pathname)) { sessionStorage.setItem('mint-told', `${p.title} ${p.what}`); return location.reload() }
  say(undo ? '이제 모두에게서 사라졌어요.' : '이제 모두에게 보여요.', undo); setTimeout(() => say(''), 12000)
}
async function back(record) {
  try { say('되돌리는 중이에요'); const sha = await restore(await open(), record); remember({ sha, title: `‘${record.title}’ 글을`, what: '되살렸어요.', url: `${base}${record.key}/` }); follow() } catch (e) { fail(e) }
}
async function away(key, title, after) {
  if (!await ask(`‘${title}’ 글을 지울까요?`, '지우기', '사이트에서 사라져요. 마음이 바뀌면 바로 되돌리거나, 나중에 글쓰기의 ‘지운 글’에서 다시 꺼낼 수 있어요.')) return
  try { say('지우는 중이에요'); const { sha, record } = await remove(await open(), key, title); remember({ sha, title: `‘${title}’ 글을`, what: '지웠어요.', hide: [key], undo: record }); after() } catch (e) { fail(e) }
}

// ---------- 단추 ----------
document.head.append(el('link', { rel: 'stylesheet', href: desk + 'pen.css' + new URL(import.meta.url).search }))
const fresh = id => el('a', { className: 'pen-new', href: `${desk}#new/${id}`, textContent: '새 글' })
const tools = (key, title, after) => el('p', { className: 'pens' }, el('a', { href: `${desk}#${key}`, textContent: '고치기' }), button('지우기', () => away(key, title, after)))

$('.no-posts')?.remove()
for (const board of $$('[data-empty]')) board.hidden = false
$('.top .out')?.before(el('a', { className: 'pen-desk', href: desk, textContent: '글쓰기' }))
for (const li of $$('.boards li')) li.append(fresh(new URL($('a.big', li).href).pathname.slice(base.length, -1)))
if (board) {
  const row = el('p', { className: 'pen-row' }, fresh(board)); $('main .line').after(row)
  for (const a of $$('.list h3 a')) a.closest('article').append(tools(keyOf(a.href), a.textContent.trim(), () => follow()))
  // 이 기기에서 쓰다 만 글을 이어 쓴다
  drafts.all().then(all => { for (const d of all.filter(d => d.board === board).sort((a, b) => b.at - a.at).slice(0, 6)) row.append(el('a', { href: `${desk}#${d.id}`, textContent: `${d.up ? '고치던' : '쓰던'} 글: ${d.title || '제목 없음'}` })) }).catch(() => 0)
}
if (post) $('.when').after(tools(post, $('h1.title').textContent.trim(), () => { location.href = `${base}${post.split('/')[0]}/` }))

const told = sessionStorage.getItem('mint-told'); if (told) { sessionStorage.removeItem('mint-told'); say(`${told} 이제 모두에게 보여요.`); setTimeout(() => say(''), 6000) }
follow()
addEventListener('pageshow', e => { if (e.persisted) location.reload() }) // 글쓰기에서 뒤로 돌아오면 새로 읽는다
