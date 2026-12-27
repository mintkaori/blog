// 글방 짓기: posts/의 글을 읽어 dist/에 사이트를 만든다.  node scripts/build.mjs [--drafts]
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { AI_NOTE } from './ai-notice.mjs'
import { card } from './card.mjs'
import { esc, plain, render } from './markdown.mjs'
import { check } from './head.mjs'
import { naeun } from './naeun.mjs'
import { readPosts } from './posts.mjs'
import { rooms } from './rooms.mjs'
import { webFont } from './type.mjs'

const here = fileURLToPath(new URL('..', import.meta.url)), at = (...p) => join(here, ...p)
const hash = b => createHash('sha256').update(b).digest('hex').slice(0, 10)
const KO = /[^\x00-\x7f]/g
export const day = d => { const [y, m, n] = d.split('-').map(Number); return `${y}년 ${m}월 ${n}일` }
const short = d => { const [, m, n] = d.split('-').map(Number); return `${m}월 ${n}일` }
/** 제목의 '플러그인(Sound)에게'처럼 괄호에 붙은 말은 괄호 앞뒤에서 줄을 가르지 않는다 */
const heading = title => esc(title).replace(/[^\s()]*\([^()\s]*\)[^\s()]*/g, '<span class="whole">$&</span>')
/** 글자나 꾸밈을 고치면 꾸밈과 글꼴 파일의 이름이 바뀐다. 방금 전의 글을 갖고 있는 브라우저(10분)가 옛 파일을 찾아도 깨지지 않게 이틀 동안 함께 내보낸다 */
export async function keepPast(dist, past, now = Date.now()) {
  await mkdir(join(past, 'f'), { recursive: true }); const names = async dir => [...(await readdir(dir)).filter(f => /^(style|site|guard)-[0-9a-f]{10}\.(css|js)$/.test(f)), ...(await readdir(join(dir, 'f'))).filter(f => /\.(css|woff2)$/.test(f)).map(f => 'f/' + f)]
  const fresh = await names(dist); for (const f of fresh) await writeFile(join(past, f), await readFile(join(dist, f)))
  for (const f of await names(past)) { if (fresh.includes(f)) continue; if (now - (await stat(join(past, f))).mtimeMs < 2 * 864e5) await copyFile(join(past, f), join(dist, f)); else await rm(join(past, f)) }
}
/** 글이 쌓일수록 게시판 이름이 굵어진다(0~10단계, style.css의 .w0~.w10) */
const STEPS = [1, 2, 3, 4, 6, 9, 12, 16, 21, 28]
export const weight = count => STEPS.filter(s => count >= s).length

const KIND = { '.jpg': 1, '.jpeg': 1, '.png': 1, '.webp': 1, '.avif': 1, '.gif': 2, '.svg': 2, '.mp4': 3, '.webm': 3 }
/** 글에 딸린 그림: 위치 정보 같은 속 기록을 지우고 알맞은 크기로 줄인다 */
async function pictures(dir, out, url) {
  const map = new Map(), cache = at('.cache', 'pictures'); await mkdir(cache, { recursive: true })
  for (const name of await readdir(dir)) {
    const kind = KIND[extname(name).toLowerCase()]; if (!kind) continue
    const data = await readFile(join(dir, name)), stem = hash(data); await mkdir(out, { recursive: true })
    if (kind > 1) { const file = stem + extname(name).toLowerCase(); await writeFile(join(out, file), data); const m = kind === 2 ? await sharp(data).metadata() : {}; map.set(name, { src: url + file, video: kind === 3, width: m.width, height: m.height }); continue }
    const m = await sharp(data).rotate().metadata(), turned = (m.orientation || 1) > 4, w0 = turned ? m.height : m.width, h0 = turned ? m.width : m.height, sizes = [...new Set([Math.min(w0, 2080), ...(w0 > 1100 ? [900] : [])])], set = []
    for (const w of sizes) { const file = `${stem}-${w}.webp`, keep = join(cache, file); if (!existsSync(keep)) await sharp(data).rotate().resize(w).webp({ quality: 84, effort: 5, smartSubsample: true }).toFile(keep); await copyFile(keep, join(out, file)); set.push([url + file, w]) }
    map.set(name, { src: set[0][0], srcset: set.length > 1 ? set.map(([u, w]) => `${u} ${w}w`).join(', ') : '', width: sizes[0], height: Math.round(h0 * sizes[0] / w0) })
  }
  return map
}

/** 같은 글자 묶음이면 지난번에 만든 글꼴을 다시 쓴다 */
async function font(chars, name, dist) {
  const list = [...new Set(chars)].sort().join(''), key = hash(list + '1'), keep = at('.cache', 'fonts', key + '.woff2'); await mkdir(at('.cache', 'fonts'), { recursive: true }); await mkdir(join(dist, 'f'), { recursive: true })
  if (!existsSync(keep)) await writeFile(keep, await webFont(list))
  await copyFile(keep, join(dist, 'f', `${name}-${key}.woff2`)); return { file: `f/${name}-${key}.woff2`, range: ranges(list) }
}
function ranges(list) { const n = [...list].map(c => c.codePointAt(0)).sort((a, b) => a - b), out = []; for (let i = 0; i < n.length;) { let j = i; while (n[j + 1] === n[j] + 1) j++; out.push(`U+${n[i].toString(16)}${j > i ? '-' + n[j].toString(16) : ''}`); i = j + 1 } return out.join(',') }

export async function build({ dist = at('dist'), posts: dir = at('posts'), rooms: shelf = at('rooms'), base, quiet } = {}) {
  const site = JSON.parse(await readFile(at('site.json'), 'utf8')); base ??= site.base; const root = site.origin + base
  await mkdir(dist, { recursive: true }) // 덮어쓰기만 하고 지우지 않는다. GitHub에서는 늘 빈 곳에서 시작한다
  const posts = readPosts(dir, site.boards).map(check)
  for (const p of posts) {
    p.path = `${p.board.id}/${p.n}/`; p.url = base + p.path
    p.html = render(p.body, await pictures(p.dir, join(dist, p.path), p.url)); p.text = plain(p.html)
    p.summary ||= p.text.replace(/\s+/g, ' ').trim().slice(0, 90)
  }
  const of = id => posts.filter(p => p.board.id === id)

  // ---------- 공통 조각 ----------
  const sprout = `${base}sprout.svg`
  const name = `<a class="name" href="${base}" data-dot>민트<span class="ssaem">쌤</span> 글방<i class="dot" aria-hidden="true"></i></a>`
  // 빈 갈래의 주소와 글쓰기 경로는 유지한다. 주인 기기에서만 pen.js가 모두 펼친다.
  const vacant = b => of(b.id).length ? '' : ' hidden data-empty'
  const top = now => `<header class="top">${name}${now === null ? '' : `<nav aria-label="게시판">${site.boards.map(b => `<a href="${base}${b.id}/"${vacant(b)}${b.id === now ? ' aria-current="page"' : ''}>${b.name}</a>`).join('')}</nav>`}<a class="out" href="${site.home}">놀이터</a></header>`
  const foot = `<footer class="foot"><p>생각을 나누고 싶다면 <a href="mailto:${site.mail}">${site.mail}</a></p><p><a href="${base}feed.xml">새 글 받아 보기(RSS)</a><a href="${base}OFL.txt">글꼴 Pretendard(OFL)</a></p></footer>`
  const page = ({ title, line, path, body, kind = 'page', now, extra = '', more = '' }) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https: data:; media-src 'self'; font-src 'self'; connect-src 'self' https://api.github.com; frame-src https://www.youtube-nocookie.com; manifest-src 'self'; base-uri 'none'; form-action 'none'">
<title>${esc(title)}</title>
<meta name="description" content="${esc(line)}">
<meta name="theme-color" content="#ffffff">
<meta name="robots" content="noai, noimageai">
<link rel="canonical" href="${root}${path}">
<meta property="og:type" content="${kind === 'post' ? 'article' : 'website'}">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="${site.name}">
<meta property="og:url" content="${root}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(line)}">
<meta property="og:image" content="${root}${kind === 'post' ? path : ''}card.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
${more}<link rel="icon" type="image/svg+xml" href="${base}icon.svg">
<link rel="apple-touch-icon" href="${base}icon.png">
<link rel="alternate" type="application/rss+xml" title="${site.name}" href="${base}feed.xml">
%%STYLE%%${extra}
<script src="${base}%%SCRIPT%%" data-pen="${base}write/pen.js?%%PEN%%" data-repo="${site.repo}"></script>
</head>
<body class="${kind}">
<a class="skip" href="#main">본문으로 바로 가기</a>
${top(now)}
<main id="main">
${body}
</main>
${foot}
${AI_NOTE}
<script src="${base}%%GUARD%%"></script>
</body>
</html>
`
  const pages = new Map()

  // ---------- 첫 화면: 글이 있는 게시판과 새 글 네 개씩(그보다 지난 글은 게시판 이름을 눌러 본다) ----------
  pages.set('index.html', page({ title: site.name, line: site.line, path: '', kind: 'front', now: null, body: `<h1 class="sr-only">${site.name}</h1>
${posts.length ? '' : '<p class="no-posts">첫 글을 준비하고 있습니다.</p>'}<ul class="boards">${site.boards.map(b => { const list = of(b.id); return `<li${vacant(b)}><a class="big w${weight(list.length)}" href="${base}${b.id}/" data-dot>${b.name}<i class="dot" aria-hidden="true"></i></a><div class="latest">${list.slice(0, 4).map(p => `<a href="${p.url}"><strong>${esc(p.title)}</strong> <time datetime="${p.date}">${short(p.date)}</time></a>`).join('') || '<p class="none">아직 글이 없습니다</p>'}</div></li>` }).join('')}</ul>` }))

  // ---------- 게시판 ----------
  for (const b of site.boards) {
    const list = of(b.id); let year = ''
    const items = list.map(p => { const y = p.date.slice(0, 4), head = y !== year && (list.at(-1).date.slice(0, 4) !== list[0].date.slice(0, 4)) ? `<h2>${y}</h2>` : ''; year = y; return `${head}<article><h3><a href="${p.url}" data-dot>${esc(p.title)}<i class="dot" aria-hidden="true"></i></a></h3><p>${esc(p.summary)}</p><time datetime="${p.date}">${day(p.date)}</time></article>` }).join('')
    pages.set(`${b.id}/index.html`, page({ title: `${b.name} | ${site.name}`, line: b.line, path: b.id + '/', kind: 'board', now: b.id, body: `<h1 class="big here w${weight(list.length)}">${b.name}<i class="dot" aria-hidden="true"></i></h1>
<p class="line">${b.line}</p>
<div class="list">${items || '<p class="none">아직 글이 없습니다. 첫 글이 올라오면 이름이 조금 굵어집니다.</p>'}</div>` }))
  }

  // ---------- 글 ----------
  for (const p of posts) {
    const list = of(p.board.id), i = list.indexOf(p), older = list[i + 1], newer = list[i - 1], near = (q, label) => q ? `<a href="${q.url}"><span>${label}</span><strong>${esc(q.title)}</strong></a>` : ''
    const data = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.summary, datePublished: p.date, dateModified: p.updated || p.date, inLanguage: 'ko', author: { '@type': 'Person', name: site.author, url: site.home }, image: `${root}${p.path}card.png`, mainEntityOfPage: root + p.path }
    pages.set(p.path + 'index.html', page({ title: `${p.title} | ${site.name}`, line: p.summary, path: p.path, kind: 'post', now: p.board.id, post: p, more: `<meta property="article:published_time" content="${p.date}">\n<meta name="author" content="${site.author}">\n`, extra: `%%EXTRA ${p.path}%%`, body: `<article>
<header><h1 class="title here">${heading(p.title)}<i class="dot" aria-hidden="true"></i></h1>
<p class="lead">${esc(p.summary)}</p>
<p class="when"><a href="${base}${p.board.id}/">${p.board.name}</a><time datetime="${p.date}">${day(p.date)}</time>${p.updated ? `<span>${day(p.updated)} 고침</span>` : ''}</p></header>
<div class="text">
${p.html}</div>
</article>
${older || newer ? `<nav class="near" aria-label="${p.board.name}의 다른 글">${near(newer, '다음 글')}${near(older, '이전 글')}</nav>` : ''}` }))
    p.data = data
  }
  pages.set('404.html', page({ title: `없는 글입니다 | ${site.name}`, line: '주소가 바뀌었거나 지운 글입니다.', path: '404.html', kind: 'lost', now: '', body: `<h1 class="title here">없는 글입니다<i class="dot" aria-hidden="true"></i></h1><p class="lead">주소가 바뀌었거나 지운 글입니다. 위의 게시판에서 찾아보세요.</p>` }))

  // ---------- 글꼴: 모든 쪽에서 쓰는 묶음 하나 + 글마다 모자란 글자만 ----------
  const common = (await readFile(at('font/common.txt'), 'utf8')).trim(), latin = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '–—·…‘’“”×→−±≤≥°%'
  const shell = [...pages].filter(([k]) => !posts.some(p => k === p.path + 'index.html')).map(([, v]) => v).join('')
  const penText = (await Promise.all(['pen.js', 'key.js', 'posts.js', 'live.js', 'github.js'].map(f => readFile(at('src/write', f), 'utf8')))).join('').replace(/^\s*(\/\/|\/\*\*).*$/gm, '')
  const books = existsSync(at('books.json')) ? JSON.parse(await readFile(at('books.json'), 'utf8')) : { books: [] }, kid = await naeun({ root: here, dist, base, quiet }), play = await rooms({ dir: shelf, dist, base })
  const core = new Set([...latin, ...common, ...(shell.match(KO) || []), ...(penText.match(KO) || []), ...(JSON.stringify(books).match(KO) || []), ...(kid.text.match(KO) || []), ...(play.text.match(KO) || []), ...(posts.map(p => p.title).join('').match(KO) || [])]), main = await font([...core].join(''), 'base', dist)
  const ks = new TextDecoder('euc-kr').decode(Uint8Array.from({ length: 25 * 94 * 2 }, (_, i) => i % 2 ? 0xA1 + (i >> 1) % 94 : 0xB0 + Math.floor((i >> 1) / 94))), full = await font(latin + ks + 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㄲㄸㅃㅆㅉㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣㅐㅒㅔㅖㅘㅙㅚㅝㅞㅟㅢ', 'full', dist)
  for (const p of posts) {
    const lack = [...new Set(pages.get(p.path + 'index.html').match(KO) || [])].filter(c => !core.has(c)); let link = ''
    if (lack.length) { const f = await font(lack.join(''), 'more', dist), css = `@font-face{font-family:MintGarden;src:url('${base}${f.file}') format('woff2');font-weight:45 930;font-display:swap;unicode-range:${f.range}}`, file = `f/more-${hash(css)}.css`; await writeFile(join(dist, file), css); link = `\n<link rel="stylesheet" href="${base}${file}">` }
    pages.set(p.path + 'index.html', pages.get(p.path + 'index.html').replace(`%%EXTRA ${p.path}%%`, link))
  }

  // ---------- 글쓰기 화면 조각의 판 번호: 하나라도 바뀌면 모두 새로 받는다 ----------
  const parts = ['app.js', 'github.js', 'admin.js', 'drafts.js', 'key.js', 'posts.js', 'live.js', 'pen.js', 'wait.js', 'write.css', 'pen.css'], marked = await readFile(fileURLToPath(import.meta.resolve('marked')), 'utf8')
  const deskStamp = hash((await Promise.all([...parts.map(f => `src/write/${f}`), 'scripts/head.mjs', 'scripts/markdown.mjs'].map(f => readFile(at(f), 'utf8')))).join('') + marked)
  const linked = (code, own = deskStamp) => code.replace(/(from|import\()\s*'(\.{1,2}\/[\w./-]+\.js)'/g, (_, how, path) => `${how}${how === 'from' ? ' ' : ''}'${path}?${path.startsWith('./') ? own : deskStamp}'`)

  // ---------- 모습과 움직임 ----------
  const css = `@font-face{font-family:MintGarden;src:url('${base}${main.file}') format('woff2');font-weight:45 930;font-display:swap;unicode-range:${main.range}}\n` + (await readFile(at('src/style.css'), 'utf8')).replaceAll('%%BASE%%', base), js = await readFile(at('src/site.js'), 'utf8'), guard = await readFile(at('src/guard.js'), 'utf8')
  const cssFile = `style-${hash(css)}.css`, jsFile = `site-${hash(js)}.js`, guardFile = `guard-${hash(guard)}.js`; await writeFile(join(dist, cssFile), css); await writeFile(join(dist, jsFile), js); await writeFile(join(dist, guardFile), guard)
  for (const [file, html] of pages) { await mkdir(join(dist, file, '..'), { recursive: true }); await writeFile(join(dist, file), html.replace('%%STYLE%%', `<link rel="preload" as="font" type="font/woff2" href="${base}${main.file}" crossorigin>\n<link rel="stylesheet" href="${base}${cssFile}">`).replace('%%SCRIPT%%', jsFile).replace('%%GUARD%%', guardFile).replace('%%PEN%%', deskStamp)) }

  // ---------- 그림, 새 글 소식 ----------
  await copyFile(at('src/sprout.svg'), join(dist, 'sprout.svg')); await copyFile(at('src/icon.svg'), join(dist, 'icon.svg')); await copyFile(at('font/OFL.txt'), join(dist, 'OFL.txt')); await sharp(at('src/icon.svg'), { density: 300 }).resize(180).flatten({ background: '#fff' }).png().toFile(join(dist, 'icon.png'))
  const cards = at('.cache', 'cards'); await mkdir(cards, { recursive: true })
  const draw = async (title, small, out) => { const keep = join(cards, hash(title + small + 'v1') + '.png'); if (!existsSync(keep)) await writeFile(keep, await card(title, small)); await copyFile(keep, join(dist, out)) }
  await draw(site.name, site.line, 'card.png'); for (const p of posts) await draw(p.title, p.board.name, p.path + 'card.png')
  await writeFile(join(dist, 'posts.json'), JSON.stringify({ name: site.name, font: { src: base + main.file, range: main.range }, full: { src: base + full.file }, rooms: play.stamps, boards: site.boards.map(b => ({ id: b.id, name: b.name, line: b.line, url: `${base}${b.id}/`, count: of(b.id).length })), posts: posts.slice(0, 40).map(p => ({ board: p.board.id, title: p.title, summary: p.summary, date: p.date, url: p.url })) }))
  const rss = s => esc(s).replace(/%%/g, ''), abs = html => html.replace(/(src|href)="\//g, `$1="${site.origin}/`)
  await writeFile(join(dist, 'feed.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${site.name}</title><link>${root}</link><description>${rss(site.line)}</description><language>ko</language><atom:link href="${root}feed.xml" rel="self" type="application/rss+xml"/>${posts.slice(0, 20).map(p => `<item><title>${rss(p.title)}</title><link>${root}${p.path}</link><guid>${root}${p.path}</guid><pubDate>${new Date(p.date + 'T09:00:00+09:00').toUTCString()}</pubDate><category>${p.board.name}</category><description>${esc(abs(p.html))}</description></item>`).join('')}</channel></rss>\n`)
  await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...site.boards.map(b => b.id + '/'), ...posts.map(p => p.path)].map(u => `<url><loc>${root}${u}</loc></url>`).join('')}</urlset>\n`)
  // ---------- 서재의 책 ----------
  await writeFile(join(dist, 'books.json'), JSON.stringify(books))

  // ---------- 글쓰기 화면: 무엇이든 칠 수 있게 한글 2,350자를 모두 담은 글꼴을 쓴다 ----------
  const desk = join(dist, 'write'), blob = text => { const b = Buffer.from(text); return createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex') }
  await mkdir(desk, { recursive: true })
  for (const file of parts) { const code = await readFile(at('src/write', file), 'utf8'); await writeFile(join(desk, file), file.endsWith('.js') ? linked(code) : code) }
  await writeFile(join(desk, 'head.js'), linked(await readFile(at('scripts/head.mjs'), 'utf8'))); await writeFile(join(desk, 'marked.js'), marked)
  await writeFile(join(desk, 'markdown.js'), linked((await readFile(at('scripts/markdown.mjs'), 'utf8')).replace("from 'marked'", "from './marked.js'")))
  await writeFile(join(desk, 'posts.json'), JSON.stringify(posts.map(p => ({ sha: blob(p.source.replaceAll('\r\n', '\n')), title: p.title, date: p.date, summary: p.summary }))))
  await writeFile(join(desk, 'info.json'), JSON.stringify({ repo: site.repo, workshop: site.workshop })) // 놀이터의 고치기와 작업 중 공방이 저장소 이름을 여기서 읽는다(이름만 있고, 비공개 저장소의 속은 열쇠가 있어야 열린다)
  await writeFile(join(desk, 'font.css'), `@font-face{font-family:MintGarden;src:url('${base}${full.file}') format('woff2');font-weight:45 930;font-display:swap}\n`)
  const info = { repo: site.repo, origin: site.origin, base, home: site.home, mail: site.mail, boards: site.boards, style: base + cssFile, script: base + jsFile }
  await writeFile(join(desk, 'index.html'), (await readFile(at('src/write/index.html'), 'utf8')).replaceAll('%%BASE%%', base).replaceAll('%%STAMP%%', deskStamp).replace('%%SITE%%', () => JSON.stringify(info).replaceAll('<', '\\u003c')))
  // ---------- 나은이의 글쓰기: 글쓰기의 부품을 함께 쓴다 ----------
  const pen = join(dist, 'naeun', 'write'), own = ['app.js', 'write.css', 'likes.js']; await mkdir(pen, { recursive: true })
  const kidStamp = hash((await Promise.all(own.map(f => readFile(at(`src/naeun-write/${f}`), 'utf8')))).join('') + deskStamp)
  for (const file of [...own, 'mark.svg']) { const code = await readFile(at('src/naeun-write', file), 'utf8'); await writeFile(join(pen, file), file.endsWith('.js') ? linked(code, kidStamp) : code) }
  await writeFile(join(pen, 'index.json'), JSON.stringify(kid.index)); await writeFile(join(dist, 'naeun', 'family.json'), JSON.stringify({ repo: site.family }))
  const kidInfo = { repo: site.repo, family: site.family, origin: site.origin, base, home: site.home, style: base + cssFile, script: base + jsFile }
  await writeFile(join(pen, 'index.html'), (await readFile(at('src/naeun-write/index.html'), 'utf8')).replaceAll('%%BASE%%', base).replaceAll('%%STAMP%%', kidStamp).replace('%%SITE%%', () => JSON.stringify(kidInfo).replaceAll('<', '\\u003c')))
  if (process.env.GITHUB_ACTIONS && dir === at('posts')) await keepPast(dist, at('.cache', 'past'))
  await writeFile(join(dist, 'version.txt'), process.env.GITHUB_SHA || 'local')
  if (!quiet) console.log(`글방: 글 ${posts.length}개 (${site.boards.map(b => `${b.name} ${of(b.id).length}`).join(', ')}) · 기본 글꼴 ${((await readFile(join(dist, main.file))).length / 1000).toFixed(0)}KB`)
  return { site, posts, dist, base }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build()
