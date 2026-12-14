// 시험용 가짜 GitHub: 저장소 하나를 메모리에 두고, 글쓰기가 쓰는 주소만 흉내 낸다. 커밋이 생기면 글방을 실제로 다시 짓는다(1분 걸리는 일을 1초로)
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, extname, join, normalize, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from '../scripts/build.mjs'

const here = fileURLToPath(new URL('..', import.meta.url)), sha = (type, b) => createHash('sha1').update(`${type} ${b.length}\0`).update(b).digest('hex')
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' }

export async function world({ key = 'github_pat_TEST', delay = 900, extra = {}, skip = [] } = {}) {
  const blobs = new Map(), commits = new Map(), trees = new Map(), root = await mkdtemp(join(tmpdir(), 'pen-')); let head, dist, serial = 0, queue = Promise.resolve()
  const put = b => { const s = sha('blob', b); blobs.set(s, b); return s }
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])
  const commit = (tree, message) => { const t = sha('tree', Buffer.from(JSON.stringify([...tree]))), c = sha('commit', Buffer.from(t + message + serial++)); trees.set(t, tree); commits.set(c, { tree: t, parent: head, message }); head = c; return c }
  const first = new Map(); for (const dir of ['posts', 'rooms', 'naeun'].filter(d => !skip.includes(d))) if (existsSync(join(here, dir))) for (const f of walk(join(here, dir))) first.set(relative(here, f).replaceAll('\\', '/'), put(readFileSync(f)))
  for (const f of ['books.json', 'site.json']) first.set(f, put(readFileSync(join(here, f)))); for (const [f, text] of Object.entries(extra)) first.set(f, put(Buffer.from(text)))
  const files = (at = head) => trees.get(commits.get(at).tree)
  /** 지금 커밋으로 글방을 새로 짓는다 */
  const publish = at => queue = queue.then(async () => {
    const src = join(root, 'src-' + at.slice(0, 8) + serial++), out = join(root, 'dist-' + at.slice(0, 8) + serial++)
    for (const [path, s] of files(at)) if (/^(posts|rooms)\//.test(path)) { await mkdir(dirname(join(src, path)), { recursive: true }); await writeFile(join(src, path), blobs.get(s)) }
    await mkdir(join(src, 'posts'), { recursive: true }); await build({ posts: join(src, 'posts'), rooms: join(src, 'rooms'), dist: out, quiet: true }); await writeFile(join(out, 'version.txt'), at); dist = out
  })
  commit(first, '처음'); await publish(head)

  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (path.startsWith('/api/manage/login')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"admin":false,"ready":false}') }
    let file = path.startsWith('/blog/') ? normalize(join(dist, path.slice(6))) : ''; if (file && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    const ok = file.startsWith(normalize(dist)) && existsSync(file); if (!ok) { res.writeHead(404, { 'content-type': MIME['.html'] }); return createReadStream(join(dist, '404.html')).pipe(res) }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); createReadStream(file).pipe(res)
  }); await new Promise(ok => server.listen(0, 'localhost', ok))

  const calls = []
  /** api.github.com 대신 답한다(Playwright의 route) */
  async function answer(route) {
    const r = route.request(), url = new URL(r.url()), path = url.pathname.replace('/repos/mintkaori/blog', ''), body = r.postData() ? JSON.parse(r.postData()) : null, J = (d, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(d) })
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    calls.push(r.method() + ' ' + path); if (r.headers().authorization !== 'Bearer ' + key) return J({ message: 'Bad credentials' }, 401)
    if (path === '') return J({ full_name: 'mintkaori/blog', permissions: { push: true } })
    if (path === '/git/trees/main') return J({ tree: [...files()].map(([path, sha]) => ({ path, sha, type: 'blob' })) })
    if (path.startsWith('/git/blobs/')) return route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: blobs.get(path.slice(11)) })
    if (path === '/git/blobs') return J({ sha: put(Buffer.from(body.content, 'base64')) }, 201)
    if (path === '/git/ref/heads/main') return J({ object: { sha: head } })
    if (path.startsWith('/git/commits/')) return J({ tree: { sha: commits.get(path.slice(13)).tree } })
    if (path === '/git/trees') { const t = new Map(trees.get(body.base_tree)); for (const f of body.tree) { if (f.sha === null) { if (!t.has(f.path)) return J({ message: 'tree.sha' }, 422); t.delete(f.path) } else t.set(f.path, f.sha ?? put(Buffer.from(f.content))) } const s = sha('tree', Buffer.from(JSON.stringify([...t].sort()))); trees.set(s, t); return J({ sha: s }, 201) }
    if (path === '/git/commits') { const s = sha('commit', Buffer.from(body.tree + body.message + serial++)); commits.set(s, { tree: body.tree, parent: body.parents[0], message: body.message }); return J({ sha: s }, 201) }
    if (path === '/git/refs/heads/main') { if (commits.get(body.sha).parent !== head) return J({ message: 'not a fast forward' }, 422); head = body.sha; const at = head; setTimeout(() => publish(at), delay); return J({}) }
    const m = path.match(/^\/compare\/(\w+)\.\.\.(\w+)$/); if (m) { for (let c = m[2], n = 0; c; c = commits.get(c)?.parent, n++) if (c === m[1]) return J({ status: n ? 'ahead' : 'identical' }); return J({ status: 'diverged' }) }
    return J({ message: 'no ' + path }, 404)
  }
  return {
    url: `http://localhost:${server.address().port}/blog/`, key, answer, calls, files, head: () => head, message: (at = head) => commits.get(at).message, read: path => blobs.get(files().get(path)), idle: async () => { await new Promise(r => setTimeout(r, delay + 50)); await queue },
    /** 다른 기기에서 올린 것처럼 커밋을 하나 끼워 넣는다 */
    push(changes, message) { const t = new Map(files()); for (const [p, v] of Object.entries(changes)) v === null ? t.delete(p) : t.set(p, put(Buffer.from(v))); const c = commit(t, message); publish(c); return c },
    close: () => new Promise(ok => server.close(ok)),
  }
}
