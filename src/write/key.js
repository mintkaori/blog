// 이 기기의 열쇠와 '민트쌤 기기' 표시. 글쓰기 화면(app.js)과 글방 화면의 단추(pen.js)가 함께 쓴다.
// 나은이의 가족 기기도 같은 자리에 열쇠를 두므로, 고치기 단추는 열쇠가 아니라 표시(mint-owner)가 있는 기기에만 나온다.
import { signedIn, via } from './admin.js'
import { storage } from './github.js'

export const KEY = 'mint-write-key', OWNER = 'mint-owner'
const get = name => { try { return localStorage.getItem(name) } catch { return null } }
export const secret = () => get(KEY)
/** 민트쌤 기기인가: true, 아니라고 했으면 false, 아직 묻지 않았으면 null */
export const owner = () => ({ 1: true, 0: false })[get(OWNER)] ?? null
export const own = on => localStorage.setItem(OWNER, on ? '1' : '0')
/** 이 기기를 잊는다. 작업 중 공방을 다시 열 때 먼저 보이려고 남겨 둔 목록도 지운다 */
export function forget() { for (const name of [KEY, OWNER, 'mint-making']) localStorage.removeItem(name) }

/** 글방 저장소와 이어진 것. 열쇠가 없으면 관리자 로그인을 쓰고, 그것도 없으면 null */
export async function connect(repo) {
  const key = secret(); if (key) return storage({ repo, key })
  return await signedIn() ? storage({ repo, key: '', local: via('gh') }) : null
}

// 브라우저의 비밀번호 저장소(크롬, 삼성 인터넷, 엣지)에 열쇠를 맡긴다. 같은 계정을 쓰는 다른 기기에서는 붙여 넣지 않고 골라서 넣는다.
// 맡길지는 브라우저가 그때 묻는다. 이 기능이 없는 브라우저에서는 조용히 넘어간다
export const vault = 'PasswordCredential' in globalThis
const ID = '민트쌤 열쇠'
export const keep = async key => { if (vault) try { await navigator.credentials.store(new PasswordCredential({ id: ID, name: ID, password: key })) } catch {} }
export const recall = async () => { try { return (await navigator.credentials.get({ password: true, mediation: 'required' }))?.password?.trim() || '' } catch { return '' } }
