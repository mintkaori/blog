// 글방을 명령으로 다룬다(Claude나 터미널에서). 사이트의 글쓰기와 같은 파일을 고치므로 어느 쪽에서 해도 된다.
//   node scripts/post.mjs                                   글 목록(게시판/번호, 날짜, 제목)
//   node scripts/post.mjs new column "제목" [--summary "한 줄"] [--date 2026-12-14] [--body 글.md] [사진.jpg …]
//   node scripts/post.mjs edit column/1 [--title …] [--summary …] [--date …] [--body 글.md] [사진.jpg …]
//   node scripts/post.mjs drop column/1                     글 지우기(저장소의 지난 기록에는 남는다)
//   node scripts/post.mjs pull                              사이트에서 쓰고 고친 것 받아 오기
//   node scripts/post.mjs send ["무엇을 했는지"]             받아 오고 → 모두 지어 검사하고 → 올리고 → 사이트에 나타날 때까지 기다린다
// new·edit·drop은 이 컴퓨터의 파일만 바꾼다. send를 해야 공개된다. 본문의 그림은 파일 이름만 쓴다: ![설명](사진.jpg)
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { build } from './build.mjs'
import { check, compose, parse } from './head.mjs'
import { readPosts } from './posts.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)), at = (...p) => join(root, ...p), site = JSON.parse(readFileSync(at('site.json'), 'utf8'))
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 27 }).trimEnd(), stop = message => { console.error(message); process.exit(1) }
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date()), PARTS = ['posts', 'books.json', 'rooms', 'naeun']
const boardOf = id => site.boards.find(b => b.id === id || b.name === id) || stop(`게시판은 ${site.boards.map(b => `${b.id}(${b.name})`).join(', ')} 가운데 하나예요.`)
const find = key => { const [b, n] = String(key).split('/'), board = boardOf(b), dir = at('posts', board.id, n || ''); if (!/^\d+$/.test(n || '') || !existsSync(join(dir, 'post.md'))) stop(`${key} 글이 없어요. 번호는 목록에서 확인해 주세요.`); return { board, n: +n, dir, file: join(dir, 'post.md') } }
/** 공개해도 되는지 한 번 더 볼 것 */
const risky = text => [[/01[016789][- .]?\d{3,4}[- .]?\d{4}/, '전화번호처럼 보이는 숫자'], [/\d{6}[- ]?[1-4]\d{6}/, '주민등록번호처럼 보이는 숫자'], [new RegExp(`[\\w.+-]+@(?!example\\.)[\\w-]+\\.[a-z]{2,}`, 'i'), '메일 주소']].filter(([re]) => re.test(text.replaceAll(site.mail, ''))).map(([, why]) => why)

export const pull = () => { git('pull', '-q', '--rebase', '--autostash', 'origin', 'main'); return git('log', '-1', '--format=%h %s') }
/** 고친 것을 검사하고 올린다. 사이트에 나타나면 끝난다 */
export async function send(message, { wait = !process.env.POST_NO_WAIT } = {}) {
  pull(); const changed = git('-c', 'core.quotepath=false', 'status', '--porcelain', '--untracked-files=all', '--', ...PARTS.filter(p => existsSync(at(p)) || git('ls-files', '--', p))).split('\n').filter(Boolean).map(l => l.slice(3).trim().replace(/^"|"$/g, ''))
  if (!changed.length) { console.log('바뀐 글이 없어요. GitHub의 새 내용만 받아 왔어요.'); return null }
  const dist = mkdtempSync(join(tmpdir(), 'blog-')); try { await build({ dist }) } finally { rmSync(dist, { recursive: true, force: true }) } // 글 하나라도 잘못되면 여기서 멈춘다
  for (const f of changed) if (/\.(md|json)$/.test(f) && existsSync(at(f))) { const why = risky(readFileSync(at(f), 'utf8')); if (why.length) console.warn(`살펴보세요: ${f}에 ${why.join(', ')}이(가) 있어요.`) }
  git('add', '-A', '--', ...PARTS.filter(p => existsSync(at(p)) || git('ls-files', '--', p))); git('commit', '-q', '-m', message || `글 ${changed.length}개 파일 고침`); git('push', '-q', 'origin', 'HEAD:main'); const sha = git('rev-parse', 'HEAD'); console.log(`올렸어요(${changed.length}개 파일): ${changed.slice(0, 6).join(', ')}${changed.length > 6 ? ' …' : ''}`)
  if (!wait) return sha
  for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 5000)); if ((await fetch(`${site.origin}${site.base}version.txt?${Date.now()}`).then(r => r.text()).catch(() => '')).trim() === sha) { console.log(`모두에게 보여요: ${site.home.replace(/\/$/, '')}${site.base}`); return sha } }
  console.log('올렸지만 아직 사이트에 나타나지 않았어요. 저장소의 Actions를 확인해 주세요.'); return sha
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command = 'list', ...rest] = process.argv.slice(2), { values: v, positionals: [what, ...more] } = parseArgs({ args: rest, allowPositionals: true, options: { title: { type: 'string' }, summary: { type: 'string' }, date: { type: 'string' }, body: { type: 'string' } } })
  const pictures = (dir, files) => { for (const f of files) { if (!existsSync(f)) stop(`그림 파일이 없어요: ${f}`); copyFileSync(f, join(dir, basename(f))) } }, show = key => `${site.home.replace(/\/$/, '')}${site.base}${key}/`
  if (command === 'list') for (const p of readPosts(at('posts'), what ? [boardOf(what)] : site.boards)) console.log(`${p.board.id}/${p.n}  ${p.date}  ${p.title}`)
  else if (command === 'pull') console.log('받아 왔어요. 가장 새 것: ' + pull())
  else if (command === 'send') await send(what)
  else if (command === 'new') {
    const board = boardOf(what), title = more.shift(); if (!title) stop('제목을 적어 주세요: new column "제목"'); pull()
    const dir0 = at('posts', board.id), n = 1 + Math.max(0, ...(existsSync(dir0) ? readdirSync(dir0) : []).map(Number).filter(Number.isFinite)), dir = join(dir0, String(n)), post = check({ title, date: v.date || today(), summary: v.summary || '', body: v.body ? readFileSync(v.body, 'utf8') : '' })
    mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'post.md'), compose(post)); pictures(dir, more); console.log(`만들었어요: posts/${board.id}/${n}/post.md${post.body ? '' : ' (본문이 비어 있어요. 이 파일에 이어서 쓰세요)'}\n올리면 여기에 나타나요: ${show(`${board.id}/${n}`)}`)
  } else if (command === 'edit') {
    const p = find(what), old = parse(readFileSync(p.file, 'utf8')), next = check({ ...old, ...Object.fromEntries(['title', 'summary', 'date'].filter(k => v[k] !== undefined).map(k => [k, v[k]])), ...(v.body ? { body: readFileSync(v.body, 'utf8') } : {}) }); if (next.date !== today()) next.updated = today()
    writeFileSync(p.file, compose(next)); pictures(p.dir, more); console.log(`고쳤어요: posts/${p.board.id}/${p.n}/post.md`)
  } else if (command === 'drop') { const p = find(what), { title } = parse(readFileSync(p.file, 'utf8')); rmSync(p.dir, { recursive: true }); console.log(`지웠어요: ${title}\nsend를 하기 전에는 git으로 되돌릴 수 있어요.`) }
  else stop('쓸 수 있는 말: list, new, edit, drop, pull, send')
}
