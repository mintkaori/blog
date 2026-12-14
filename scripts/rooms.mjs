// 놀이터(mintssaem.vercel.app)의 방들: rooms/의 파일을 한 장(rooms.json)으로 묶는다.
// 놀이터는 이 한 장을 읽어, 새로 배포하지 않고도 고친 내용을 보여 준다. 파일마다 saved(고친 때)가 있고, 놀이터에 구워 둔 것보다 새것만 쓰인다.
//   apps.json 앱 목록 · site.json 첫 화면 한 줄, 소개, 대표작 · science.json 과학 자료 · office.json 교무업무 · library.json 서재 소개 한 줄
//   icons/ scenes/ 사이트에서 새로 올린 아이콘과 벽 그림
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export const ROOMS = ['apps', 'site', 'science', 'office', 'library']
export async function rooms({ dir, dist, base }) {
  const all = {}, stamps = {}
  for (const name of ROOMS) {
    const file = join(dir, name + '.json'); if (!existsSync(file)) continue
    const data = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')); if (Number.isNaN(Date.parse(data.saved))) throw new Error(`rooms/${name}.json에 고친 때(saved)가 없습니다.`)
    all[name] = data; stamps[name] = data.saved
  }
  for (const kind of ['icons', 'scenes']) if (existsSync(join(dir, kind))) { await mkdir(join(dist, 'rooms', kind), { recursive: true }); for (const f of await readdir(join(dir, kind))) if (/^[\w.-]+\.webp$/.test(f)) await copyFile(join(dir, kind, f), join(dist, 'rooms', kind, f)) }
  // 이 저장소에 그림이 있는 앱에는 그 주소를 적어 준다. 나머지는 놀이터가 배포할 때 만든 그림을 쓴다
  for (const app of all.apps?.apps || []) for (const [from, to] of [['icon', 'iconUrl'], ['scene', 'sceneUrl']]) { const f = app[from]?.replace(/\.\w+$/, '.webp'); if (f && existsSync(join(dir, f))) app[to] = `${base}rooms/${f}` }
  const text = JSON.stringify(all); if (Object.keys(all).length) await writeFile(join(dist, 'rooms.json'), text)
  return { stamps, text }
}
