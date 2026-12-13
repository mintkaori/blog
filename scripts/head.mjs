// 글머리(맨 위 --- 사이의 제목과 날짜)를 읽고 쓴다. 글쓰기 화면(브라우저)에서도 함께 쓴다.
const KEYS = { '제목': 'title', '날짜': 'date', '요약': 'summary', '고침': 'updated', title: 'title', date: 'date', summary: 'summary', updated: 'updated' }

/** '이름: 값'과 본문을 나눈다 */
export function parse(text) {
  const m = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/); if (!m) throw new Error('글머리(--- 사이의 제목과 날짜)가 없습니다.')
  const head = {}
  for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i < 0) continue; const k = KEYS[line.slice(0, i).trim()]; if (k) head[k] = line.slice(i + 1).trim() }
  return { title: head.title || '', date: head.date || '', summary: head.summary || '', updated: head.updated || '', body: m[2].trim() }
}
const flat = s => String(s || '').replace(/\s+/g, ' ').trim()
export const compose = ({ title, date, summary, updated, body }) => ['---', `제목: ${flat(title)}`, `날짜: ${date}`, `요약: ${flat(summary)}`, ...(updated ? [`고침: ${updated}`] : []), '---', '', body.trim(), ''].join('\n')

export function check(p) {
  if (!p.title) throw new Error('제목이 없습니다.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date) || Number.isNaN(Date.parse(p.date))) throw new Error('날짜는 2026-12-13처럼 적어 주세요.')
  return p
}
