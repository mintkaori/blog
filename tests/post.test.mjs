import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const here = fileURLToPath(new URL('..', import.meta.url))
test('명령으로 글을 쓰고, 고치고, 지우고, 사이트에서 고친 것과 합쳐 올린다', async () => {
  // 저장소를 통째로 베껴, 가짜 GitHub(빈 저장소)를 상대로 해 본다
  const dir = mkdtempSync(join(tmpdir(), 'post-')), hub = join(dir, 'hub.git'), work = join(dir, 'work'), other = join(dir, 'other'), git = (at, ...a) => execFileSync('git', ['-C', at, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' }).trim()
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', hub]); cpSync(here, work, { recursive: true, filter: f => !/[\\/](node_modules|dist|\.git|\.cache)$/.test(f) }); rmSync(join(work, 'posts/devlog'), { recursive: true, force: true }); git(dir, 'init', '-q', '-b', 'main', work); git(work, 'config', 'user.name', 't'); git(work, 'config', 'user.email', 't@example.com'); git(work, 'config', 'core.autocrlf', 'false')
  git(work, 'add', '-A'); git(work, 'commit', '-qm', '처음'); git(work, 'remote', 'add', 'origin', hub); git(work, 'push', '-q', 'origin', 'main'); symlinkSync(join(here, 'node_modules'), join(work, 'node_modules'), 'junction')
  const post = (...a) => execFileSync(process.execPath, ['scripts/post.mjs', ...a], { cwd: work, encoding: 'utf8', env: { ...process.env, POST_NO_WAIT: '1' }, stdio: ['ignore', 'pipe', 'pipe'] })
  const pic = join(dir, '사진.png'), body = join(dir, 'body.md'); await sharp({ create: { width: 40, height: 30, channels: 3, background: '#8ac' } }).png().toFile(pic); writeFileSync(body, '첫 문단\n\n![눈](사진.png)')
  assert.match(post('new', '개발후기', '명령으로 쓴 글', '--summary', '한 줄', '--date', '2026-12-01', '--body', body, pic), /posts\/devlog\/1\/post\.md/); assert.match(post(), /devlog\/1 {2}2026-12-01 {2}명령으로 쓴 글/)
  // 그 사이 사이트(다른 기기)에서도 글이 올라왔다
  execFileSync('git', ['clone', '-q', hub, other]); cpSync(join(work, 'posts/devlog/1'), join(other, 'posts/work/5'), { recursive: true }); git(other, 'add', '-A'); git(other, 'commit', '-qm', '사이트에서 쓴 글'); git(other, 'push', '-q', 'origin', 'main')
  assert.match(post('send', '개발후기: 명령으로 쓴 글'), /올렸어요\(2개 파일\)/); assert.ok(existsSync(join(work, 'posts/work/5/post.md')), '사이트에서 쓴 글도 받아 온다'); assert.equal(git(work, 'rev-parse', 'HEAD'), git(hub, 'rev-parse', 'main')); assert.equal(git(hub, 'log', '-1', '--format=%s', 'main'), '개발후기: 명령으로 쓴 글')
  post('edit', 'devlog/1', '--title', '고친 제목'); const text = readFileSync(join(work, 'posts/devlog/1/post.md'), 'utf8'); assert.match(text, /제목: 고친 제목\n날짜: 2026-12-01/); assert.match(text, /고침: \d{4}-\d{2}-\d{2}/); assert.match(text, /!\[눈\]\(사진\.png\)/)
  // 잘못된 글은 올라가지 않는다
  const before = git(hub, 'rev-parse', 'main'); writeFileSync(body, '![없음](없는그림.png)'); post('edit', 'devlog/1', '--body', body); assert.throws(() => post('send'), /없는그림\.png/); assert.equal(git(hub, 'rev-parse', 'main'), before)
  assert.throws(() => post('new', '없는게시판', '글'), /게시판은/); assert.throws(() => post('edit', 'devlog/9'), /글이 없어요/)
  post('drop', 'devlog/1'); assert.match(post('send', '지움'), /올렸어요/); assert.equal(existsSync(join(work, 'posts/devlog/1')), false); assert.match(post('send'), /바뀐 글이 없어요/); rmSync(dir, { recursive: true, force: true })
})
