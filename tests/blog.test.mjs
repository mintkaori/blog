import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { build, keepPast, weight } from '../scripts/build.mjs'
import { render } from '../scripts/markdown.mjs'
import { check, compose, parse } from '../scripts/head.mjs'

test('글머리를 읽고 그대로 다시 쓴다', () => {
  const p = { title: '제목: 콜론이 든 글', date: '2026-12-13', summary: '한 줄', updated: '', body: '본문\n\n둘째 문단' }
  assert.deepEqual(parse(compose(p)), p)
  assert.throws(() => parse('글머리 없는 글')); assert.throws(() => check({ title: '가', date: '12월 13일' })); assert.throws(() => check({ title: '', date: '2026-12-13' }))
})
test('막대와 흐름, 비교 묶음을 그린다', () => {
  const html = render('```막대\n제목: 코드\n단위: 줄\n하나 | 42\n* 둘 | 1040\n```\n\n```흐름\n* 길: 가(설명) > 나\n```')
  assert.match(html, /1,040줄/); assert.match(html, /class="on"><dt>둘/); assert.match(html, /<strong>가<\/strong><span>설명/)
  assert.throws(() => render('```막대\n하나 | 많음\n```'), /숫자/); assert.throws(() => render('![그림](없는.png)'), /없는\.png/)
})
test('스크립트 주소는 링크가 되지 않고 코드는 글자로 남는다', () => {
  assert.doesNotMatch(render('[누르기](javascript:alert(1))'), /href/); assert.match(render('```js\nconst a = "<b>"\n```'), /&lt;b&gt;/)
})
test('글이 쌓일수록 이름이 굵어진다', () => { const w = [0, 1, 2, 5, 10, 40].map(weight); assert.deepEqual([...w].sort((a, b) => a - b), w); assert.equal(w[0], 0); assert.equal(w.at(-1), 10) })
test('글 하나로 사이트 전체를 짓는다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'blog-')), posts = join(root, 'posts'), dist = join(root, 'dist'), source = compose({ title: '뷁스런 제목 <b>', date: '2026-12-01', summary: '한 줄', body: '처음 쓰는 글자 쀍 하나' })
  await mkdir(join(posts, 'lesson', '3'), { recursive: true }); await writeFile(join(posts, 'lesson', '3', 'post.md'), source)
  const r = await build({ posts, dist, quiet: true }); assert.equal(r.posts.length, 1)
  const read = f => readFile(join(dist, f), 'utf8'), home = await read('index.html'), post = await read('lesson/3/index.html'), desk = await read('write/index.html'), feed = JSON.parse(await read('posts.json'))
  assert.match(home, /lesson\/3\//); assert.match(post, /&lt;b&gt;/); assert.match(post, /f\/more-/); assert.doesNotMatch(home + post + desk, /%%|style="|<script>(?!<)/); assert.equal(feed.posts[0].url, '/blog/lesson/3/'); assert.equal(feed.boards[0].count, 1)
  assert.doesNotMatch(home + post, />글쓰기<\/a>/)
  assert.equal(home.match(/<li hidden data-empty>/g)?.length, 3)
  assert.equal(post.match(/hidden data-empty/g)?.length, 3)
  assert.match(await read('work/index.html'), /아직 글이 없습니다/)
  // 글쓰기 화면은 GitHub가 붙이는 파일 이름표(sha)로 어느 글인지 알아본다
  assert.equal(JSON.parse(await read('write/posts.json'))[0].sha, createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0${source}`).digest('hex'))
})
test('첫 화면은 게시판마다 새 글부터 네 개를 보인다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'blog-')), posts = join(root, 'posts'), dist = join(root, 'dist')
  for (const n of [1, 2, 3, 4, 5]) { await mkdir(join(posts, 'column', String(n)), { recursive: true }); await writeFile(join(posts, 'column', String(n), 'post.md'), compose({ title: `글 ${n}`, date: `2026-12-0${n}`, summary: '한 줄', body: '본문' })) }
  await build({ posts, dist, quiet: true }); const home = await readFile(join(dist, 'index.html'), 'utf8')
  assert.deepEqual([...home.matchAll(/<strong>글 (\d)<\/strong>/g)].map(m => +m[1]), [5, 4, 3, 2])
})
test('방금 전의 꾸밈과 글꼴은 이틀 동안 함께 내보내고, 그 뒤에는 치운다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'blog-')), past = join(root, 'past'), a = join(root, 'a'), b = join(root, 'b'), c = join(root, 'c'), css = n => `style-${String(n).repeat(10)}.css`
  for (const [d, n] of [[a, 1], [b, 2], [c, 3]]) { await mkdir(join(d, 'f'), { recursive: true }); await writeFile(join(d, css(n)), 'x' + n); await writeFile(join(d, 'f', `base-${n}.woff2`), 'f' + n); await writeFile(join(d, 'index.html'), 'h') }
  await keepPast(a, past); await keepPast(b, past)
  assert.equal(await readFile(join(b, css(1)), 'utf8'), 'x1'); assert.equal(await readFile(join(b, 'f', 'base-1.woff2'), 'utf8'), 'f1')
  await keepPast(c, past, Date.now() + 3 * 864e5); await assert.rejects(readFile(join(c, css(1)))); await assert.rejects(readFile(join(past, css(1)))); assert.equal(await readFile(join(c, css(3)), 'utf8'), 'x3')
})
