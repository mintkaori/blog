// 올린 글을 지우고 되살리는 일. 글쓰기 화면(app.js)과 글방 화면의 단추(pen.js)가 함께 쓴다.
// 지운 글은 저장소의 지난 기록에 남아 있어서, 파일의 이름표(sha)만 적어 두면 언제든 되살릴 수 있다.
const GONE = 'mint-gone', MOST = 30
export const folder = key => `posts/${key}/`
/** 이 기기에서 지운 글: [{ key: 'lesson/3', title, at, files: [{ path, sha }] }], 새로 지운 것이 앞 */
export const gone = () => { try { return JSON.parse(localStorage.getItem(GONE)) || [] } catch { return [] } }
const save = list => localStorage.setItem(GONE, JSON.stringify(list.slice(0, MOST)))
export const drop = key => save(gone().filter(g => g.key !== key))

/** 글 하나를 사이트에서 지운다. 커밋 이름표와 되살릴 때 쓸 기록을 돌려준다 */
export async function remove(store, key, title) {
  const files = (await store.files()).filter(f => f.path.startsWith(folder(key))); if (!files.length) throw new Error('이미 지운 글이에요.')
  const sha = await store.commit(`지움: ${title}`, new Map(files.map(f => [f.path, null]))), record = { key, title, at: Date.now(), files }
  save([record, ...gone().filter(g => g.key !== key)]); return { sha, record }
}
/** 지운 글을 그 자리에 그대로 되살린다 */
export async function restore(store, record) {
  if ((await store.files()).some(f => f.path.startsWith(folder(record.key)))) throw new Error('그 사이 같은 자리에 다른 글이 올라왔어요. 글쓰기에서 열어 다시 올려 주세요.')
  const sha = await store.commit(`되살림: ${record.title}`, new Map(record.files.map(f => [f.path, { sha: f.sha }]))); drop(record.key); return sha
}
