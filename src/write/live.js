// 올린 것이 사이트에 나타날 때까지(GitHub가 새로 짓는 1분쯤) 기다린다. 다른 쪽으로 옮겨 가도 이어서 알려 준다.
const NAME = 'mint-live', SPAN = 15 * 60e3
/** x: { sha, title, what: '올렸어요' 같은 말, url, hide: ['lesson/3'], undo: 되살릴 기록 } */
export const remember = x => localStorage.setItem(NAME, JSON.stringify({ ...x, at: Date.now() }))
export const pending = () => { try { const p = JSON.parse(localStorage.getItem(NAME)); return p && Date.now() - p.at < SPAN ? p : null } catch { return null } }
export const settle = () => localStorage.removeItem(NAME)

/** 지금 공개된 판이 이 커밋을 담고 있나. 그 사이 다른 커밋이 더 올라와 판이 앞서갔어도 알아본다 */
export async function arrived(base, sha, store) {
  try { const now = (await (await fetch(`${base}version.txt?${Date.now()}`, { cache: 'no-store' })).text()).trim(); return now === sha || (/^[\da-f]{40}$/.test(now) && !!await store?.holds(sha, now)) } catch { return false }
}
/** 나타날 때까지 기다린다. 5분이 넘으면 false */
export async function until(base, sha, store, every = 4000) {
  for (const end = Date.now() + 5 * 60e3; Date.now() < end;) { if (await arrived(base, sha, store)) return true; await new Promise(r => setTimeout(r, every)) }
  return false
}
