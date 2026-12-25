// 글방 저장소(GitHub)와 이야기한다. 글 하나를 올릴 때 글과 그림을 한 번의 커밋으로 묶는다.
const WHY = { 401: '열쇠가 맞지 않거나 기간이 지났습니다. 새 열쇠를 넣어 주세요.', 403: '이 열쇠로는 글을 올릴 수 없습니다. 저장소의 Contents 쓰기 권한을 확인해 주세요.', 404: '저장소를 찾지 못했습니다. 열쇠를 만들 때 그 저장소를 골랐는지 확인해 주세요.' }
const base64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s) }

export function storage({ repo, key, local }) {
  // local: 이 컴퓨터의 글쓰기 창이 gh로 대신 말한다('/gh' 글방, '/ghf' 가족 저장소)
  const base = local ? (typeof local === 'string' ? local : '/gh') : `https://api.github.com/repos/${repo}`
  const call = async (path, { method = 'GET', body, raw } = {}) => {
    let r; try {
      r = await fetch(base + path, { method, cache: 'no-store', headers: { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(local ? { 'x-write-key': key } : { Authorization: 'Bearer ' + key }), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) })
    } catch { throw new Error('GitHub에 닿지 않습니다. 인터넷 연결을 확인해 주세요.') }
    // 관리자 로그인 서버는 GitHub에 닿기 전에 스스로 막으면 그 까닭을 적어 보낸다(x-mint-own)
    const own = local && !r.ok && r.headers.get('x-mint-own') ? (await r.clone().json().catch(() => null))?.message : null
    if (!r.ok) throw Object.assign(new Error(own || WHY[r.status] || `GitHub가 요청을 받지 않았습니다(${r.status}).`), { status: r.status })
    return raw ? r : r.json()
  }
  return {
    async hello() { const r = await call(''); if (!r.permissions?.push) throw Object.assign(new Error(WHY[403]), { status: 403 }); return r.full_name },
    /** 지금 저장소에 있는 파일 목록 */
    async files() { const t = await call('/git/trees/main?recursive=1'); return t.tree.filter(f => f.type === 'blob').map(({ path, sha }) => ({ path, sha })) },
    text: async sha => (await call('/git/blobs/' + sha, { raw: true })).text(),
    blob: async sha => (await call('/git/blobs/' + sha, { raw: true })).blob(),
    /** later 커밋이 sha 커밋을 담고 있나(그 뒤에 이어진 것인가) */
    async holds(sha, later) { try { return ['ahead', 'identical'].includes((await call(`/compare/${sha}...${later}`)).status) } catch { return false } },
    /** changes: 경로 → 글자 | Blob | { sha }(저장소에 이미 있는 파일) | null(지우기). 그 사이 다른 곳에서 올렸으면 새 상태 위에 다시 얹는다 */
    async commit(message, changes) {
      const tree = []
      for (const [path, v] of changes) {
        if (v === null || v.sha) { tree.push({ path, mode: '100644', type: 'blob', sha: v && v.sha }); continue }
        if (typeof v === 'string') { tree.push({ path, mode: '100644', type: 'blob', content: v }); continue }
        const { sha } = await call('/git/blobs', { method: 'POST', body: { encoding: 'base64', content: base64(new Uint8Array(await v.arrayBuffer())) } }); tree.push({ path, mode: '100644', type: 'blob', sha })
      }
      for (let round = 0; ; round++) {
        const head = (await call('/git/ref/heads/main')).object.sha, at = (await call('/git/commits/' + head)).tree.sha
        const next = await call('/git/trees', { method: 'POST', body: { base_tree: at, tree } }); if (next.sha === at) return head
        const made = await call('/git/commits', { method: 'POST', body: { message, tree: next.sha, parents: [head] } })
        try { await call('/git/refs/heads/main', { method: 'PATCH', body: { sha: made.sha } }); return made.sha } catch (e) { if (round > 2 || ![409, 422].includes(e.status)) throw e }
      }
    },
  }
}
