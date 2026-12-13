// 쓰는 중인 글은 이 기기(브라우저)에만 둔다
const open = () => new Promise((ok, no) => { const r = indexedDB.open('mint-write', 1); r.onupgradeneeded = () => r.result.createObjectStore('drafts', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
let db
const run = async (mode, f) => { db ??= await open(); return new Promise((ok, no) => { const t = db.transaction('drafts', mode), r = f(t.objectStore('drafts')); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error) }) }
export const drafts = { all: () => run('readonly', s => s.getAll()), save: d => run('readwrite', s => s.put(d)), drop: id => run('readwrite', s => s.delete(id)) }
