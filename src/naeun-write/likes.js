// 좋아하는 것과 놀이 상자: 나은이가 직접 담고 뺀다. 저장소마다 likes.json 한 파일이다.
// '모두'는 글방 저장소의 naeun/likes.json, '우리 가족만'은 가족 저장소의 likes.json. 빌드(scripts/naeun.mjs)와 글쓰기 화면이 같은 규칙을 쓴다.
//   links 좋아하는 것   toys 놀이 상자에 넣은 앱(차례대로)   seen 놀이 상자를 고를 때 목록에 있던 앱
export const PIC = /^https:\/\/(?:yt3\.googleusercontent\.com|yt3\.ggpht\.com|i\.ytimg\.com)\/[\w\-./=%~]+$/
const url = s => { try { const u = new URL(String(s ?? '')); return u.protocol === 'https:' && !u.username && !u.password ? (u.hash = '', u) : null } catch { return null } }
const clip = (s, n) => [...String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, n).join('')
const KINDS = ['channel', 'video', 'link'], MAX = 60
/** 앱 이름표의 목록. 놀이터의 앱 목록(rooms-rules.js)이 받는 이름표면 여기서도 받는다 */
const ids = v => Array.isArray(v) ? [...new Set(v.filter(t => typeof t === 'string' && /^[\w-]{1,80}$/.test(t)))].slice(0, 1000) : null

/** 저장소에서 읽은 것을 믿지 않고 다시 고른다: https 주소, 유튜브 그림 서버의 그림, 짧은 이름만 */
export function clean(d) {
  const links = [], had = new Set(), toys = ids(d?.toys), seen = ids(d?.seen)
  for (const l of Array.isArray(d?.links) ? d.links : []) {
    const u = url(l?.url), title = clip(l?.title, 80); if (!u || !title || had.has(u.href)) continue; had.add(u.href)
    links.push({ kind: KINDS.includes(l.kind) ? l.kind : 'link', title, url: u.href, ...(PIC.test(l.image || '') ? { image: l.image } : {}), ...(clip(l.by, 60) ? { by: clip(l.by, 60) } : {}), date: /^\d{4}-\d{2}-\d{2}$/.test(l.date || '') ? l.date : '' })
    if (links.length >= MAX) break
  }
  return { ...(toys && { toys }), ...(seen && { seen }), links }
}

/** 놀이 상자에 보일 앱의 차례. 고를 때 목록에 없던 앱(seen에 없는 것)은 그 뒤에 나온 새 앱이라 저절로 맨 앞에 든다. 뺀 앱은 seen에 남아 다시 나오지 않는다.
 *  놀이터의 src/naeun-cards.js에 있는 것과 같은 줄이다(저장소가 달라 베껴 둔다. 놀이터의 tests/toys.test.mjs가 같은지 본다) */
export const toyBox = (apps, toys, seen) => [...apps.filter(id => !seen.includes(id) && !toys.includes(id)), ...toys.filter(id => apps.includes(id))]

/** 바꾼 것 하나를 가장 새 파일 위에 다시 얹는다. 그 사이 다른 기기에서 바꾼 것을 덮지 않는다 */
export function apply(d, op) {
  const x = clean(d)
  if (op.add) x.links = [op.add, ...x.links.filter(l => l.url !== op.add.url)]
  if (op.del) x.links = x.links.filter(l => l.url !== op.del)
  // 놀이 상자: 누른 것(turn, 이름표 → 넣기/빼기)만 얹는다. apps는 누른 화면의 목록에 있던 앱, first는 아직 고른 적이 없을 때의 toys와 seen.
  // 그 목록에 없던 앱은 seen에 적지 않는다. 오래 열어 둔 화면에서 눌러도 그 사이에 나온 앱이 빠지지 않는다. 기준(seen)을 모르는 옛 놀이터에서도 적지 않는다
  if (op.turn) {
    const toys = x.toys || op.first.toys, seen = x.seen || op.first.seen, now = toyBox([...op.apps, ...toys], toys, seen || op.apps)
    x.toys = [...now.filter(id => op.turn.get(id) !== false), ...[...op.turn].filter(([id, on]) => on && !now.includes(id)).map(([id]) => id)]
    if (seen) x.seen = [...seen, ...op.apps]
  }
  return clean(x)
}
