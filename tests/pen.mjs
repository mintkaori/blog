// npm run test:pen : 민트쌤 기기에서 글을 쓰고, 고치고, 지우고, 되살리는 일을 실제 크롬으로 해 본다(GitHub는 가짜, 글방은 실제로 다시 짓는다)
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { world } from './hub.mjs'

const hub = await world(), B = hub.url, out = process.env.SHOTS; if (out) await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true }), errors = []
async function device({ width = 1440, height = 900, store = {} } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 }); await context.route('https://api.github.com/**', hub.answer)
  await context.addInitScript(s => { if (location.hostname !== 'localhost' || sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', 1); for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v) }, store)
  const page = await context.newPage(); page.on('pageerror', e => errors.push('오류 ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/status of 40[14]/.test(m.text())) errors.push('콘솔 ' + m.text().slice(0, 200)) }); return page
}
const shot = async (page, name) => { if (out) { await page.waitForTimeout(350); await page.screenshot({ path: `${out}/${name}.png` }) } }
const text = (page, s) => page.locator(s).textContent(), state = page => text(page, '#state')
const fits = async page => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, '옆으로 넘치지 않는다 ' + page.url())
const big = async (page, s) => { await page.waitForFunction(() => [...document.querySelectorAll('link[rel=stylesheet]')].every(l => l.sheet)); for (const e of await page.locator(s).all()) if (await e.isVisible()) { const b = await e.boundingBox(); assert(b.height >= 36 && b.width >= 36, `누르기 쉬운 크기: ${s} ${JSON.stringify(b)}`) } }
const photo = { name: '눈사람.jpg', mimeType: 'image/jpeg', buffer: await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#7fb7d8' } }).jpeg().toBuffer() }

try {
  // ---------- 손님: 단추도, 단추 파일도 받지 않는다 ----------
  const guest = await device(), asked = []; guest.on('request', r => asked.push(r.url()))
  for (const p of ['', 'column/', 'column/1/']) {
    await guest.goto(B + p); await guest.waitForLoadState('networkidle')
    assert.equal(await guest.locator('a[href="/blog/write/"], [data-empty]:visible').count(), 0)
    if (!p) assert(await guest.locator('.boards li:visible .latest strong').count() > 0)
  }
  assert.equal(await guest.locator('.pens, .pen-new, .pen-desk, .pen-live').count(), 0); assert(!asked.some(u => /pen\.|api\.github/.test(u)), '손님은 더 받는 것이 없다'); await guest.context().close()

  // ---------- 나은이의 가족 기기(열쇠는 있지만 민트쌤 기기가 아니다): 단추가 없고, 글쓰기에서 한 번만 묻는다 ----------
  const family = await device({ store: { 'mint-write-key': hub.key } }); await family.goto(B); await family.waitForTimeout(400); assert.equal(await family.locator('.pen-new').count(), 0, '열쇠만 있는 기기에는 단추가 없다')
  await family.goto(B + 'write/'); await family.waitForSelector('#offer:not([hidden])'); await shot(family, 'offer'); await family.click('#offer [value=no]'); await family.goto(B); await family.waitForTimeout(400); assert.equal(await family.locator('.pen-new').count(), 0)
  await family.goto(B + 'write/'); await family.waitForSelector('#key:has-text("열쇠 있음")'); assert(await family.locator('#offer').isHidden(), '한 번 답하면 다시 묻지 않는다'); await family.context().close()

  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const small = width < 600, page = await device({ width, height }), tag = `${width}-`, words = small ? '휴대폰에서 쓴 글' : '컴퓨터에서 쓴 글'
    // ---------- 기기 등록 ----------
    await page.goto(B + 'write/'); await page.waitForSelector('#key:has-text("이 기기 등록")'); await page.click('#key'); await page.waitForSelector('#keys[open]'); assert.match(await page.locator('#make').getAttribute('href'), /^https:\/\/github\.com\/settings\/personal-access-tokens\/new\?.*contents=write/); assert(await page.locator('#admin-way').isHidden(), '설정하지 않은 관리자 로그인은 보이지 않는다'); await shot(page, tag + 'register')
    await page.fill('#secret', 'github_pat_WRONG'); await page.click('#keep'); await page.waitForFunction(() => document.querySelector('#keys-note').textContent.includes('열쇠가 맞지')); await page.fill('#secret', hub.key); await page.click('#keep'); await page.waitForSelector('#keys:not([open])', { state: 'attached' }); await page.waitForFunction(() => localStorage.getItem('mint-owner') === '1')
    // ---------- 첫 화면과 게시판의 단추 ----------
    await page.goto(B); await page.waitForSelector('.boards .pen-new'); assert.equal(await page.locator('.boards .pen-new:visible').count(), 4); await fits(page); await big(page, '.pen-new, .pen-desk'); await shot(page, tag + 'front')
    await page.goto(B + 'lesson/'); await page.waitForSelector('.pen-row .pen-new'); await shot(page, tag + 'board-empty'); await page.click('.pen-row .pen-new'); await page.waitForSelector('body.editing #post:not([hidden])'); assert.equal(await page.evaluate(() => document.activeElement.id), 'title', '제목부터 쓴다')
    // ---------- 쓰기: 제목, 한 줄, 본문, 사진 ----------
    await page.fill('#title', words); await page.fill('#summary', '한 줄 소개'); await page.fill('#body', '첫 문단입니다.'); await page.setInputFiles('#file', photo); await page.waitForFunction(() => document.querySelector('#body').value.includes('![')); await page.waitForTimeout(700); await fits(page); await shot(page, tag + 'editor')
    await page.reload(); await page.waitForFunction(w => document.querySelector('#title')?.value === w, words) // 쓰다가 새로 읽어도 그 글이 다시 열린다
    const before = hub.head(); await page.click('#send'); await page.waitForSelector('#sure[open]'); await shot(page, tag + 'confirm'); await page.click('#sure [value=yes]'); await page.waitForFunction(() => document.querySelector('#state').textContent.includes('1분쯤')); assert.notEqual(hub.head(), before); assert.match(hub.message(), new RegExp(`^수업성찰: ${words}`))
    assert(await page.evaluate(() => !document.querySelector('#send').disabled || document.querySelector('#send').textContent === '고친 것 올리기'), '기다리는 동안에도 쓸 수 있다')
    const key = [...hub.files().keys()].filter(f => /^posts\/lesson\/\d+\/post\.md$/.test(f)).at(-1).match(/lesson\/\d+/)[0]; assert([...hub.files().keys()].some(f => f.startsWith(`posts/${key}/p`) && f.endsWith('.webp')), '사진을 줄여 함께 올린다')
    // ---------- 바로 게시판으로 가도 알려 주고, 다 지어지면 저절로 나타난다 ----------
    await page.goto(B + 'lesson/'); await page.waitForSelector(`.list h3 a[href$="/${key}/"]`, { timeout: 15000 }); await page.waitForSelector('.pen-live:has-text("이제 모두에게 보여요")'); await page.waitForSelector('.list .pens'); await fits(page); await big(page, '.pens a, .pens button'); await shot(page, tag + 'board')
    // ---------- 고치기 ----------
    await page.click('.list .pens a'); await page.waitForFunction(w => document.querySelector('#title')?.value === w, words); assert.equal(new URL(page.url()).hash, '#' + key); assert(await page.locator('#send').isDisabled(), '고친 것이 없으면 올릴 수 없다')
    await page.fill('#title', words + ' 고침'); await page.waitForTimeout(650); await page.click('#send'); await page.click('#sure [value=yes]'); await page.waitForSelector('#state a', { timeout: 15000 }); await hub.idle()
    await page.goto(`${B}${key}/`); await page.waitForSelector('.post .pens'); assert.equal((await text(page, 'h1.title')).trim(), words + ' 고침'); assert.equal(await page.locator('.text img').count(), 1); await fits(page); await shot(page, tag + 'post')
    // ---------- 지우기: 그만두면 그대로, 지우면 게시판으로 가고 바로 숨는다. 되돌리기도 된다 ----------
    const kept = hub.head(); await page.click('.pens button'); await page.waitForSelector('.pen-ask[open]'); await shot(page, tag + 'ask'); await page.click('.pen-ask [value=no]'); assert.equal(hub.head(), kept)
    await page.click('.pens button'); await page.click('.pen-ask [value=yes]'); await page.waitForURL(B + 'lesson/'); await page.waitForSelector('.pen-live button:has-text("되돌리기")'); assert.equal(await page.locator(`.list h3 a[href$="/${key}/"]`).count(), 0, '다시 지어지기 전에도 숨긴다'); assert(![...hub.files().keys()].some(f => f.startsWith(`posts/${key}/`))); await shot(page, tag + 'deleted')
    await page.click('.pen-live button'); await page.waitForFunction(() => document.querySelector('.pen-live').textContent.includes('되살렸어요')); assert([...hub.files().keys()].some(f => f.startsWith(`posts/${key}/`))); await page.waitForSelector(`.list h3 a[href$="/${key}/"]`, { timeout: 15000 })
    // ---------- 목록에서 지우고, 나중에 글쓰기의 '지운 글'에서 꺼내 같은 자리에 다시 올린다 ----------
    await page.waitForSelector('.list .pens'); await page.click('.list .pens button'); await page.click('.pen-ask [value=yes]'); await page.waitForSelector('.pen-live button:has-text("되돌리기")'); await hub.idle(); await page.goto(B + 'write/#lesson'); await page.waitForSelector('.item:has-text("지운 글")'); await shot(page, tag + 'gone')
    await page.click('.item:has-text("지운 글")'); await page.waitForFunction(w => document.querySelector('#title').value === w + ' 고침', words); await page.fill('#body', (await page.inputValue('#body')) + '\n\n다시 올리며 덧붙인 문단.'); await page.waitForTimeout(650); await page.click('#send'); await page.click('#sure [value=yes]'); await page.waitForSelector('#state a', { timeout: 15000 })
    assert([...hub.files().keys()].includes(`posts/${key}/post.md`), '있던 자리에 다시 올라간다'); assert.match(hub.read(`posts/${key}/post.md`).toString(), /덧붙인 문단/); assert.equal(await page.locator('.item:has-text("지운 글")').count(), 0)
    // ---------- 글쓰기 화면에서 지우기 ----------
    await page.click('#away'); await page.click('#sure [value=yes]'); await page.waitForSelector('#state button:has-text("되돌리기")'); assert(![...hub.files().keys()].some(f => f.startsWith(`posts/${key}/`))); await hub.idle()
    // ---------- 열쇠를 지우면 단추도 사라진다 ----------
    if (small) { await page.goto(B + 'write/'); await page.waitForSelector('#key:has-text("열쇠 있음")') } else await page.waitForTimeout(200)
    await page.click('#key'); await page.click('#forget'); await page.waitForSelector('#key:has-text("이 기기 등록")'); await page.goto(B); await page.waitForTimeout(400); assert.equal(await page.locator('.pen-new').count(), 0); await page.context().close()
  }

  // ---------- 올리는 사이 다른 기기에서도 올렸으면 둘 다 남는다 ----------
  const two = await device({ store: { 'mint-write-key': hub.key, 'mint-owner': '1' } }); await two.goto(B + 'write/#new/work'); await two.waitForSelector('#post:not([hidden])'); await two.fill('#title', '동시에 쓴 글'); await two.fill('#body', '본문'); await two.waitForTimeout(650); await two.click('#send')
  hub.push({ 'posts/devlog/7/post.md': '---\n제목: 다른 기기에서 쓴 글\n날짜: 2026-12-14\n요약: \n---\n\n본문\n' }, '다른 기기'); await two.click('#sure [value=yes]'); await two.waitForSelector('#state a', { timeout: 15000 }); for (const f of ['posts/devlog/7/post.md', 'posts/work/1/post.md']) assert([...hub.files().keys()].includes(f), f)
  await two.context().close(); assert.deepEqual(errors, []); console.log('글방 단추 · 손님, 가족 기기, 기기 등록, 쓰기·사진·고치기·지우기·되돌리기·지운 글 꺼내기, 동시에 올리기, 열쇠 지우기 (컴퓨터와 휴대폰) 통과')
} finally { await browser.close(); await hub.close() }
