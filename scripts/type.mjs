// 글꼴: Pretendard Variable에서 쓰는 글자만 골라 웹 글꼴을 만든다.
import { readFileSync } from 'node:fs'
import opentype from 'opentype.js'
import subsetFont from 'subset-font'
import wawoff from 'wawoff2'

const source = readFileSync(new URL('../font/PretendardVariable.ttf', import.meta.url))

// 고친 글꼴에는 원래 이름(Pretendard)을 쓸 수 없다(OFL 예약 이름). 길이가 같은 이름으로 바꿔 글꼴 표의 자리가 밀리지 않게 한다.
function renamed() {
  const font = Buffer.from(source), count = font.readUInt16BE(4)
  for (let t = 12; t < 12 + count * 16; t += 16) {
    if (font.toString('ascii', t, t + 4) !== 'name') continue
    const at = font.readUInt32BE(t + 8), table = font.subarray(at, at + font.readUInt32BE(t + 12)), store = table.readUInt16BE(4)
    for (let i = 0; i < table.readUInt16BE(2); i++) {
      const r = 6 + 12 * i, id = table.readUInt16BE(r + 6); if (![1, 3, 4, 6, 16, 25].includes(id) && id < 256) continue
      const start = store + table.readUInt16BE(r + 10), name = table.subarray(start, start + table.readUInt16BE(r + 8))
      const code = s => table.readUInt16BE(r) === 1 ? Buffer.from(s) : Buffer.from(s, 'utf16le').swap16(), hit = name.indexOf(code('Pretendard'))
      if (hit >= 0) code('MintGarden').copy(name, hit)
    }
    return font
  }
  throw new Error('글꼴 이름 표가 없습니다.')
}
const ready = renamed()

/** 글자들만 담은 가변 웹 글꼴(woff2) */
export async function webFont(chars) {
  const sfnt = await subsetFont(ready, chars, { targetFormat: 'sfnt', noHinting: true })
  if (sfnt.includes(Buffer.from('Pretendard', 'utf16le').swap16())) throw new Error('글꼴 이름을 바꾸지 못했습니다.')
  return Buffer.from(await wawoff.compress(sfnt))
}
/** 그림에 글자를 그릴 때 쓰는, 굵기를 정한 글꼴 */
export async function outline(chars, weight) {
  const b = await subsetFont(source, chars, { targetFormat: 'sfnt', variationAxes: { wght: weight }, noHinting: true })
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
