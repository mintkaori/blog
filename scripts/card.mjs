// 글마다 공유할 때 보이는 그림(1200×630). 흰 바탕에 제목과 마침표 하나
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { outline } from './type.mjs'

const bud = readFileSync(new URL('../src/sprout.svg', import.meta.url), 'utf8').replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '')
const INK = '#14323b', SOFT = '#58707a', DOT = '#f05032'

export async function card(title, small) {
  const bold = await outline(title + ' 민트쌤글방', 780), thin = await outline(small, 520), width = (f, s, size, track) => [...s].reduce((w, c) => w + f.getAdvanceWidth(c, size) + track * size, 0)
  const draw = (f, s, x, y, size, fill, track) => { let d = ''; for (const c of s) { d += f.getPath(c, x, y, size).toPathData(1); x += f.getAdvanceWidth(c, size) + track * size } return { svg: `<path d="${d}" fill="${fill}"/>`, x } }
  // 낱말을 끊지 않고 세 줄 안에 들어가는 가장 큰 크기를 찾는다
  let lines = [], size = 104
  for (; size > 40; size -= 4) { lines = []; for (const w of title.split(/\s+/)) { const l = lines.at(-1), t = l ? l + ' ' + w : w; if (l !== undefined && width(bold, t, size, -.05) <= 1030) lines[lines.length - 1] = t; else lines.push(w) } if (lines.length <= (size > 76 ? 2 : 3) && lines.every(l => width(bold, l, size, -.05) <= 1030)) break }
  const gap = size * 1.2, y0 = 86 + size * .86; let end = 0, body = ''
  lines.forEach((l, i) => { const r = draw(bold, l, 82, y0 + i * gap, size, INK, -.05); body += r.svg; end = r.x })
  const yd = y0 + (lines.length - 1) * gap, r = size * .088; body += `<circle cx="${end + size * .12}" cy="${yd - r}" r="${r}" fill="${DOT}"/>`
  body += draw(thin, small, 86, 548, 34, SOFT, -.03).svg
  const brand = '민트쌤 글방', bw = width(bold, brand, 34, -.05), bx = 1114 - bw; body += draw(bold, brand, bx, 548, 34, INK, -.05).svg
  const sx = bx + width(bold, '민트', 34, -.05); body += `<g transform="translate(${sx + 1.5} ${548 - 34 * .93}) scale(${.8 * 34 / 702}) translate(-1725 707)">${bud}</g>`
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#fff"/>${body}</svg>`)).png({ palette: true, quality: 92, effort: 8 }).toBuffer()
}
