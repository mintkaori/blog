// 내 컴퓨터에서 보기: node scripts/serve.mjs [포트]
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' }
export function serve(dist, base = '/blog/', port = 0) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (path === '/' || path === base.slice(0, -1)) { res.writeHead(302, { Location: base }); return res.end() }
    let file = path.startsWith(base) ? normalize(join(dist, path.slice(base.length))) : ''; if (!file.startsWith(normalize(dist))) file = ''
    if (file && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    const ok = file && existsSync(file); if (!ok) file = join(dist, '404.html')
    res.writeHead(ok ? 200 : 404, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); createReadStream(file).pipe(res)
  })
  return new Promise(ok => server.listen(port, '127.0.0.1', () => ok({ server, url: `http://127.0.0.1:${server.address().port}${base}` })))
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const { url } = await serve(fileURLToPath(new URL('../dist', import.meta.url)), '/blog/', +(process.argv[2] || 4180)); console.log('글방 미리보기 ' + url + '\n종료는 Ctrl+C') }
