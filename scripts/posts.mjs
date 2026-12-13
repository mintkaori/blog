// 글 읽기: posts/게시판/번호/post.md
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const KEYS = { '제목': 'title', '날짜': 'date', '요약': 'summary', '고침': 'updated', title: 'title', date: 'date', summary: 'summary', updated: 'updated' }

/** 맨 위 --- 사이의 '이름: 값'과 본문을 나눈다 */
export function parse(text) {
  const m = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/); if (!m) throw new Error('글머리(--- 사이의 제목과 날짜)가 없습니다.')
  const head = {}
  for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i < 0) continue; const k = KEYS[line.slice(0, i).trim()]; if (k) head[k] = line.slice(i + 1).trim() }
  return { title: head.title || '', date: head.date || '', summary: head.summary || '', updated: head.updated || '', body: m[2].trim() }
}
export const compose = ({ title, date, summary, updated, body }) => ['---', `제목: ${title}`, `날짜: ${date}`, `요약: ${summary}`, ...(updated ? [`고침: ${updated}`] : []), '---', '', body.trim(), ''].join('\n')

export function check(p) {
  if (!p.title) throw new Error('제목이 없습니다.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date) || Number.isNaN(Date.parse(p.date))) throw new Error('날짜는 2026-12-13처럼 적어 주세요.')
  return p
}

/** 폴더 하나에 든 글 전부. 새 글이 앞 */
export function readPosts(root, boards) {
  const out = []
  for (const board of boards) {
    const dir = join(root, board.id); if (!existsSync(dir)) continue
    for (const n of readdirSync(dir)) {
      const file = join(dir, n, 'post.md'); if (!/^\d+$/.test(n) || !existsSync(file)) continue
      try { out.push({ board, n: +n, dir: join(dir, n), ...parse(readFileSync(file, 'utf8')) }) } catch (e) { throw new Error(`${board.name} ${n}번 글: ${e.message}`) }
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.n - a.n || a.board.id.localeCompare(b.board.id))
}
