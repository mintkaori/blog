// 나은이의 놀이터에 걸리는 것: 독서감상문(naeun/books/번호/post.md), 그림(naeun/gallery/번호/item.md + 그림 파일), 좋아하는 것과 놀이 상자(naeun/likes.json).
// dist/naeun/에 홈페이지가 읽어 가는 books.json, gallery.json, likes.json과 줄인 그림을 만든다. 가족만 보는 것은 비공개 저장소에 있고 여기에는 없다.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import sharp from 'sharp'
import { check, parse } from './head.mjs'
import { esc } from './markdown.mjs'
import { clean } from '../src/naeun-write/likes.js'

const hash = b => createHash('sha256').update(b).digest('hex').slice(0, 10)
const blob = text => { const b = Buffer.from(text.replaceAll('\r\n', '\n')); return createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex') }
const PHOTO = /\.(jpe?g|png|webp|avif|heic)$/i
const numbered = async dir => existsSync(dir) ? (await readdir(dir)).filter(n => /^\d+$/.test(n)).map(Number).sort((a, b) => a - b) : []

/** 그림 하나를 두 크기로 줄인다. 위치 정보 같은 속 기록은 남기지 않는다 */
async function shrink(file, out, url, cache, sizes) {
  const data = await readFile(file), stem = hash(data), meta = await sharp(data).rotate().metadata(), turned = (meta.orientation || 1) > 4
  const w0 = turned ? meta.height : meta.width, h0 = turned ? meta.width : meta.height, made = []
  for (const want of sizes) {
    const w = Math.min(want, w0), name = `${stem}-${w}.webp`, keep = join(cache, name)
    if (!made.some(m => m.w === w)) { if (!existsSync(keep)) await sharp(data).rotate().resize(w).webp({ quality: 84, effort: 5, smartSubsample: true }).toFile(keep); await copyFile(keep, join(out, name)); made.push({ w, src: url + name }) }
  }
  const big = made[0]; return { src: big.src, thumb: made.at(-1).src, srcset: made.map(m => `${m.src} ${m.w}w`).join(', '), w: big.w, h: Math.round(h0 * big.w / w0) }
}

export async function naeun({ root, dist, base, quiet }) {
  const src = join(root, 'naeun'), out = join(dist, 'naeun'), cache = join(root, '.cache', 'pictures'); await mkdir(out, { recursive: true }); await mkdir(cache, { recursive: true })
  const books = [], gallery = [], index = []

  // ---------- 독서감상문 ----------
  for (const n of await numbered(join(src, 'books'))) {
    const dir = join(src, 'books', String(n)), file = join(dir, 'post.md'); if (!existsSync(file)) continue
    const text = await readFile(file, 'utf8'), p = parse(text); p.title ||= p.book ? `${p.book}을 읽고` : ''
    try { check(p) } catch (e) { throw new Error(`나은이의 감상문 ${n}번: ${e.message}`) }
    const folder = join(out, 'books', String(n)), url = `${base}naeun/books/${n}/`; await mkdir(folder, { recursive: true }); const pics = new Map()
    for (const name of await readdir(dir)) if (PHOTO.test(name)) pics.set(name, await shrink(join(dir, name), folder, url, cache, [1400, 720]))
    const cover = p.cover && (pics.get(p.cover)?.thumb || (/^https:\/\/(?:contents\.kyobobook\.co\.kr|image\.aladin\.co\.kr|image\.yes24\.com)\/[\w/.%-]+$/.test(p.cover) ? p.cover : ''))
    const html = p.body.split(/\n{2,}/).map(t => t.trim()).filter(Boolean).map(t => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`).join('')
    books.push({ n, title: p.title, date: p.date, summary: p.summary || p.body.replace(/\s+/g, ' ').trim().slice(0, 80), book: p.book || '', author: p.author || '', rating: Math.max(0, Math.min(5, +p.rating || 0)), cover: cover || '', link: /^https:\/\//.test(p.link || '') ? p.link : '', html })
    index.push({ path: `naeun/books/${n}/post.md`, sha: blob(text), title: p.title, date: p.date })
  }
  // ---------- 그림 ----------
  for (const n of await numbered(join(src, 'gallery'))) {
    const dir = join(src, 'gallery', String(n)), file = join(dir, 'item.md'); if (!existsSync(file)) continue
    const text = await readFile(file, 'utf8'), p = parse(text); try { check(p) } catch (e) { throw new Error(`나은이의 그림 ${n}번: ${e.message}`) }
    const folder = join(out, 'gallery', String(n)), url = `${base}naeun/gallery/${n}/`; await mkdir(folder, { recursive: true })
    const images = []; for (const name of (await readdir(dir)).filter(f => PHOTO.test(f)).sort()) images.push(await shrink(join(dir, name), folder, url, cache, [1800, 560]))
    if (!images.length) continue
    gallery.push({ n, title: p.title, date: p.date, note: p.summary, album: p.album || '그림', images })
    index.push({ path: `naeun/gallery/${n}/item.md`, sha: blob(text), title: p.title, date: p.date })
  }
  // ---------- 좋아하는 것과 놀이 상자: 나은이가 글쓰기 화면에서 담고 뺀다 ----------
  let likes = { links: [] }; const lf = join(src, 'likes.json')
  if (existsSync(lf)) try { likes = clean(JSON.parse(await readFile(lf, 'utf8'))) } catch (e) { throw new Error(`나은이의 좋아하는 것(naeun/likes.json): ${e.message}`) }
  books.sort((a, b) => b.date.localeCompare(a.date) || b.n - a.n); gallery.sort((a, b) => b.date.localeCompare(a.date) || b.n - a.n)
  await writeFile(join(out, 'books.json'), JSON.stringify({ books })); await writeFile(join(out, 'gallery.json'), JSON.stringify({ items: gallery })); await writeFile(join(out, 'likes.json'), JSON.stringify(likes))
  if (!quiet) console.log(`나은이: 감상문 ${books.length}개 · 그림 ${gallery.length}점 · 좋아하는 것 ${likes.links.length}개`)
  return { books, gallery, likes, index, text: JSON.stringify([books.map(b => [b.title, b.summary, b.book, b.author, b.html.replace(/<[^>]+>/g, ' ')]), gallery.map(g => [g.title, g.note, g.album]), likes.links.map(l => [l.title, l.by])]) }
}
