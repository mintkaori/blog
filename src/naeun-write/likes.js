// 좋아하는 것과 놀이 상자: 나은이가 직접 담고 뺀다. 저장소마다 likes.json 한 파일이다.
// '모두'는 글방 저장소의 naeun/likes.json, '우리 가족만'은 가족 저장소의 likes.json. 빌드(scripts/naeun.mjs)와 글쓰기 화면이 같은 규칙을 쓴다.
export const PIC = /^https:\/\/(?:yt3\.googleusercontent\.com|yt3\.ggpht\.com|i\.ytimg\.com)\/[\w\-./=%~]+$/
const url = s => { try { const u = new URL(String(s ?? '')); return u.protocol === 'https:' && !u.username && !u.password ? (u.hash = '', u) : null } catch { return null } }
const clip = (s, n) => [...String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, n).join('')
const KINDS = ['channel', 'video', 'link'], MAX = 60

/** 저장소에서 읽은 것을 믿지 않고 다시 고른다: https 주소, 유튜브 그림 서버의 그림, 짧은 이름만 */
export function clean(d) {
  const links = [], seen = new Set()
  for (const l of Array.isArray(d?.links) ? d.links : []) {
    const u = url(l?.url), title = clip(l?.title, 80); if (!u || !title || seen.has(u.href)) continue; seen.add(u.href)
    links.push({ kind: KINDS.includes(l.kind) ? l.kind : 'link', title, url: u.href, ...(PIC.test(l.image || '') ? { image: l.image } : {}), ...(clip(l.by, 60) ? { by: clip(l.by, 60) } : {}), date: /^\d{4}-\d{2}-\d{2}$/.test(l.date || '') ? l.date : '' })
    if (links.length >= MAX) break
  }
  const toys = Array.isArray(d?.toys) ? [...new Set(d.toys.filter(t => typeof t === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/.test(t)))].slice(0, 40) : null
  return toys ? { toys, links } : { links }
}

/** 바꾼 것 하나를 가장 새 파일 위에 다시 얹는다. 그 사이 다른 기기에서 바꾼 것을 덮지 않는다 */
export function apply(d, op) {
  const x = clean(d)
  if (op.add) x.links = [op.add, ...x.links.filter(l => l.url !== op.add.url)]
  if (op.del) x.links = x.links.filter(l => l.url !== op.del)
  if (op.toys) x.toys = op.toys
  return clean(x)
}
