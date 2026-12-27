// npm run test:pen : 나은이의 글쓰기. 한 번 인증한 휴대전화는 올릴 때 열쇠를 다시 묻지 않는지 실제 크롬으로 해 본다(GitHub는 가짜).
// 열쇠 창은 두 경우에만 뜬다: 열쇠를 넣은 적이 없는 기기, 그리고 GitHub가 그 열쇠를 물리쳤을 때(기간이 지났거나 지운 열쇠).
// 놀이 상자에는 새로 나온 앱이 저절로 들어 있고, 뺀 앱은 빠진 채로 남는지도 본다.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { world } from './hub.mjs'

const { repo: BLOG, family: FAMILY } = JSON.parse(readFileSync(new URL('../site.json', import.meta.url), 'utf8')), KEY = 'github_pat_TEST', OPEN = { 'access-control-allow-origin': '*' }
const sha = b => createHash('sha1').update(b).digest('hex'), wait = ms => new Promise(r => setTimeout(r, ms))

/** 가짜 GitHub: 저장소 둘. can은 이 열쇠로 쓸 수 있는 저장소, slow는 답이 늦는 만큼(ms), down은 인터넷이 끊긴 동안, files는 글방 저장소에 처음부터 있는 파일 */
function github({ can = [BLOG, FAMILY], slow = 0, down = false, key = KEY, files = {} } = {}) {
  const blobs = new Map(), hub = { can, slow, down, key, repos: new Map(), calls: 0 }
  const put = b => { const s = sha(b); blobs.set(s, b); return s }, tree = files => { const s = sha(Buffer.from(JSON.stringify([...files]))); trees.set(s, files); return s }, trees = new Map(), commits = new Map()
  for (const name of [BLOG, FAMILY]) { const at = tree(new Map(name === BLOG ? Object.entries(files).map(([path, text]) => [path, put(Buffer.from(text))]) : [])), c = sha(Buffer.from(name)); commits.set(c, at); hub.repos.set(name, c) }
  hub.files = name => trees.get(commits.get(hub.repos.get(name))); hub.read = (name, path) => blobs.get(hub.files(name).get(path))
  hub.answer = async route => {
    const r = route.request(), url = new URL(r.url()), J = (d, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: OPEN, body: JSON.stringify(d) })
    if (hub.down) return route.abort('internetdisconnected')
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...OPEN, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    hub.calls++; if (hub.slow) await wait(hub.slow)
    if (r.headers().authorization !== 'Bearer ' + hub.key) return J({ message: 'Bad credentials' }, 401)
    const name = [BLOG, FAMILY].find(n => url.pathname.startsWith('/repos/' + n)), path = url.pathname.slice(7 + (name?.length || 0)), body = r.postData() ? JSON.parse(r.postData()) : null, mine = hub.can.includes(name)
    if (!name || name === FAMILY && !mine) return J({ message: 'Not Found' }, 404) // 비공개 저장소는 고르지 않은 열쇠에 없는 것처럼 답한다
    if (path === '') return J({ full_name: name, private: name === FAMILY, permissions: { push: mine } })
    if (r.method() !== 'GET' && !mine) return J({ message: 'Resource not accessible by personal access token' }, 403)
    if (path === '/git/trees/main') return J({ tree: [...hub.files(name)].map(([path, sha]) => ({ path, sha, type: 'blob' })) })
    if (path.startsWith('/git/blobs/')) return route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: OPEN, body: blobs.get(path.slice(11)) })
    if (path === '/git/blobs') return J({ sha: put(Buffer.from(body.content, 'base64')) }, 201)
    if (path === '/git/ref/heads/main') return J({ object: { sha: hub.repos.get(name) } })
    if (path.startsWith('/git/commits/')) return J({ tree: { sha: commits.get(path.slice(13)) } })
    if (path === '/git/trees') { const t = new Map(trees.get(body.base_tree)); for (const f of body.tree) f.sha === null ? t.delete(f.path) : t.set(f.path, f.sha ?? put(Buffer.from(f.content))); return J({ sha: tree(t) }, 201) }
    if (path === '/git/commits') { const c = sha(Buffer.from(body.tree + body.message + commits.size)); commits.set(c, body.tree); return J({ sha: c }, 201) }
    if (path === '/git/refs/heads/main') { hub.repos.set(name, body.sha); return J({}) }
    return J({ message: 'no ' + path }, 404)
  }
  return hub
}

const site = await world(), PAGE = site.url + 'naeun/write/', browser = await chromium.launch({ channel: 'chrome', headless: true }), errors = []
const photo = { name: '눈사람.png', mimeType: 'image/png', buffer: await sharp({ create: { width: 320, height: 240, channels: 3, background: '#7fb7d8' } }).png().toBuffer() }
async function phone(hub, saved) {
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true })
  await context.route('https://api.github.com/**', hub.answer); await context.route('**/api/link?**', r => r.fulfill({ json: { kind: 'channel', title: '따니네 만들기', url: 'https://www.youtube.com/@ddany' } })); await context.route('**/naeun/apps.json', r => r.fulfill({ json: { apps: [], chosen: [] } }))
  await context.addInitScript(k => {
    if (k && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', 1); localStorage.setItem('mint-write-key', k) }
    // 한 번이라도 열쇠 창이 열렸는지 적어 둔다
    const show = HTMLDialogElement.prototype.showModal; HTMLDialogElement.prototype.showModal = function () { if (this.id === 'keys') sessionStorage.setItem('asked', +(sessionStorage.getItem('asked') || 0) + 1); return show.call(this) }
  }, saved)
  context.setDefaultTimeout(9000); const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); return page
}
const asked = page => page.evaluate(() => +(sessionStorage.getItem('asked') || 0))
const state = (page, text) => page.waitForFunction(t => document.querySelector('#state').textContent.includes(t), text, { timeout: 9000 }).catch(async () => { throw new Error(`‘${text}’ 대신 ‘${await page.textContent('#state')}’, 열쇠 창 ${await asked(page)}번`) })
const like = async page => { await page.fill('#like-url', 'https://www.youtube.com/@ddany'); await page.tap('#like-add .main') }
const draw = async (page, title) => { await page.tap('[data-new=art]'); await page.setInputFiles('#pics', photo); await page.waitForSelector('#thumbs li'); await page.fill('#a-title', title); await page.waitForTimeout(650) }
const art = (hub, title) => [...hub.files(FAMILY).keys()].some(p => p.endsWith('item.md') && hub.read(FAMILY, p).toString().includes(title))

const cases = {
  async '느린 인터넷에서 화면을 열자마자 담기'() {
    const hub = github({ slow: 500 }), page = await phone(hub, KEY); await page.goto(PAGE); await like(page); await state(page, '담았어요')
    assert.equal(await asked(page), 0); assert.match(hub.read(FAMILY, 'likes.json').toString(), /따니네 만들기/); return page
  },
  async '사진을 고르는 사이 화면이 새로 열렸을 때 쓰던 것을 바로 올리기'() {
    const hub = github({ slow: 400 }), page = await phone(hub, KEY); await page.goto(PAGE); await draw(page, '눈사람'); await page.reload()
    await page.tap('#my-art button:has-text("눈사람")'); await page.tap('#send'); await state(page, '걸었어요'); assert.equal(await asked(page), 0); assert(art(hub, '눈사람')); return page
  },
  async '열 때 끊겨 있던 인터넷이 돌아온 뒤 올리기'() {
    const hub = github({ down: true }), page = await phone(hub, KEY); await page.goto(PAGE); await state(page, '인터넷'); await draw(page, '썰매')
    await page.tap('#send'); await state(page, '인터넷'); assert.equal(await asked(page), 0, '끊긴 동안 눌러도 열쇠를 묻지 않는다'); assert.equal(await page.inputValue('#a-title'), '썰매')
    hub.down = false; await page.tap('#send'); await state(page, '걸었어요'); assert.equal(await asked(page), 0); assert(art(hub, '썰매')); return page
  },
  async '가족 저장소만 고른 열쇠로 우리 가족만에 올리기'() {
    const hub = github({ can: [FAMILY] }), page = await phone(hub, KEY); await page.goto(PAGE); await draw(page, '별 쿠키'); await page.tap('#send'); await state(page, '걸었어요')
    assert.equal(await asked(page), 0); assert(art(hub, '별 쿠키')); await draw(page, '모두에게'); assert.equal(await page.getAttribute('[data-who=all]', 'aria-disabled'), 'true')
    await page.tap('[data-who=all]', { force: true }); await state(page, 'blog도 골라'); assert.equal(await page.getAttribute('[data-who=family]', 'aria-pressed'), 'true', '이 열쇠로 할 수 없는 ‘모두’는 까닭을 알려 주고 바뀌지 않는다'); return page
  },
  async '기간이 지난 열쇠는 까닭을 알리고 한 번만 묻기'() {
    const hub = github({ key: 'github_pat_NEW' }), page = await phone(hub, KEY); await page.goto(PAGE); await draw(page, '무지개'); await page.tap('#send'); await page.waitForSelector('#keys[open]')
    assert.match(await page.textContent('#keys-note'), /기간/); await page.fill('#secret', 'github_pat_NEW'); await page.tap('#keep'); await page.waitForSelector('#keys:not([open])', { state: 'attached' })
    assert.equal(await page.inputValue('#a-title'), '무지개', '쓰던 것은 그대로'); await page.tap('#send'); await state(page, '걸었어요'); assert.equal(await asked(page), 1); assert(art(hub, '무지개'))
    await page.reload(); await like(page); await state(page, '담았어요'); assert.equal(await asked(page), 1, '새 열쇠를 기억한다'); return page
  },
  async '열쇠를 넣은 적이 없는 기기에서만 묻기'() {
    const hub = github(), page = await phone(hub); await page.goto(PAGE); await like(page); await page.waitForSelector('#keys[open]'); assert.equal(hub.calls, 0)
    await page.fill('#secret', KEY); await page.tap('#keep'); await page.waitForSelector('#keys:not([open])', { state: 'attached' }); await page.tap('#like-add .main'); await state(page, '담았어요')
    await page.goto(PAGE); await like(page); await state(page, '담았어요'); assert.equal(await asked(page), 1, '한 번 넣으면 다시 묻지 않는다'); return page
  },
  async '새로 나온 앱은 놀이 상자에 들어 있고, 뺀 앱은 빠진 채로 남기'() {
    const hub = github({ files: { 'naeun/likes.json': JSON.stringify({ toys: ['b', 'a'], links: [] }) } }), app = id => ({ id, title: id + ' 앱' }), kept = () => JSON.parse(hub.read(BLOG, 'naeun/likes.json').toString())
    const open = async (saved, ids) => {
      const page = await phone(hub, KEY); await page.route('**/naeun/apps.json', r => r.fulfill({ json: { saved: '2026-12-25T00:00:00.000Z', chosen: ['a'], seen: ['a', 'b', 'c'], apps: ['a', 'b', 'c'].map(id => ({ ...app(id), icon: `/icons/${id}.webp` })) } }))
      await page.route('**/rooms.json', r => r.fulfill({ json: { apps: { saved, apps: ids.map(id => id === 'new2' ? { ...app(id), iconUrl: '/blog/rooms/icons/new2.webp' } : app(id)) } } })); await page.goto(PAGE); await page.waitForSelector('#my-toys [data-toy]'); return page
    }
    const on = page => page.$$eval('#my-toys [aria-pressed=true]', all => all.map(b => b.dataset.toy)), late = ['2026-12-27T00:00:00.000Z', ['new2', 'new1', 'a', 'b', 'c']]
    const old = await open('2026-12-24T00:00:00.000Z', ['a']), page = await open(...late); assert.deepEqual(await on(old), ['a', 'b'], '배포한 목록이 더 새것이면 그것을 쓴다')
    assert.deepEqual(await on(page), ['new2', 'new1', 'a', 'b'], '배포한 뒤에 올린 앱도 목록에 있고 들어 있다'); assert.equal(await page.getAttribute('[data-toy=new2] img', 'src'), '/blog/rooms/icons/new2.webp'); assert.equal(await page.getAttribute('[data-toy=new1] img', 'src'), '/icons/new1.webp')
    await page.tap('[data-toy=new1]'); await state(page, '거는 중'); assert.deepEqual(kept(), { toys: ['new2', 'b', 'a'], seen: ['a', 'b', 'c', 'new2', 'new1'], links: [] })
    await old.tap('[data-toy=c]'); await state(old, '거는 중'); assert.deepEqual(kept().toys, ['new2', 'b', 'a', 'c'], '새 앱을 모르는 화면에서 눌러도 새 앱이 빠지지 않는다')
    const again = await open(...late); assert.deepEqual(await on(again), ['new2', 'a', 'b', 'c'], '뺀 앱은 빠진 채로 남는다'); await again.tap('[data-toy=new1]'); await state(again, '거는 중'); assert.deepEqual(kept().toys, ['new2', 'b', 'a', 'c', 'new1']); return page
  },
}
try {
  const done = await Promise.allSettled(Object.values(cases).map(async f => { const page = await f(); await page.context().close() })), names = Object.keys(cases), failed = done.flatMap((d, i) => d.status === 'rejected' ? [`${names[i]}: ${String(d.reason?.message || d.reason).split('\n')[0]}`] : [])
  for (const f of failed) console.error('실패 · ' + f)
  assert.deepEqual(errors, []); assert.equal(failed.length, 0, failed.length + '가지가 통과하지 못했다')
  console.log(`나은이의 글쓰기 · ${names.join(', ')} 통과`)
} finally { await browser.close(); await site.close() }
