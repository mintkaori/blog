// 글 읽기: posts/게시판/번호/post.md
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from './head.mjs'

/** 폴더 하나에 든 글 전부. 새 글이 앞 */
export function readPosts(root, boards) {
  const out = []
  for (const board of boards) {
    const dir = join(root, board.id); if (!existsSync(dir)) continue
    for (const n of readdirSync(dir)) {
      const file = join(dir, n, 'post.md'); if (!/^\d+$/.test(n) || !existsSync(file)) continue
      try { const source = readFileSync(file, 'utf8'); out.push({ board, n: +n, dir: join(dir, n), source, ...parse(source) }) } catch (e) { throw new Error(`${board.name} ${n}번 글: ${e.message}`) }
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.n - a.n || a.board.id.localeCompare(b.board.id))
}
