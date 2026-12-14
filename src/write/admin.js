// 놀이터(mintssaem.vercel.app)에서 관리자로 로그인했으면, 열쇠 없이 놀이터 서버가 대신 GitHub에 말한다.
// 로그인 쿠키는 자바스크립트로 읽을 수 없어서, 서버에 '지금 로그인했나'를 묻는다.
const API = '/api/manage/'
/** 관리자 서버의 GitHub 대신 말하기 주소. 글방 저장소는 'gh', 가족 저장소는 'ghf' */
export const via = repo => API + repo
/** 관리자 로그인: { admin: 지금 로그인했나, ready: 비밀번호가 설정되어 있나 } */
export async function admin() {
  if (location.hostname === '127.0.0.1') return {}
  try { const r = await fetch(API + 'login', { cache: 'no-store' }); return r.ok ? await r.json() : {} } catch { return {} }
}
/** 지금 관리자로 로그인했나 */
export const signedIn = async () => (await admin()).admin === true
export const signOut = () => fetch(API + 'login?do=logout', { method: 'POST' }).catch(() => {})
/** 로그인한 뒤 돌아올 쪽을 붙인 로그인 쪽 주소 */
export const loginUrl = () => '/manage/?next=' + encodeURIComponent(location.pathname)
