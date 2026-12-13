// 마크다운을 글로 바꾼다. 그림은 이미 준비된 것(pictures: 이름 → {src, srcset, width, height})을 쓴다.
// 특별한 묶음: ```막대 ```비교 ```흐름 (쓰는 법은 README)
import { Marked } from 'marked'

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const plain = html => html.replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (_, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[c])
const num = s => { const t = String(s).replace(/[^\d.-]/g, ''), n = Number(t); if (!t || !Number.isFinite(n)) throw new Error(`막대의 값이 숫자가 아닙니다: ${s}`); return n }

// ---------- 코드 색: 설명은 옅게, 글자열은 초록, 뼈대가 되는 말은 굵게 ----------
const WORDS = 'as async await break case class const continue def default else enum export extends false fn for from function if impl import in let loop match mod move mut new null None of pub return self static struct super switch this throw trait true True type uniform use var void while with yield'.split(' ')
function paint(text, lang) {
  if (!lang || /^(txt|text|글)$/.test(lang)) return esc(text)
  const line = /^(py|python|sh|bash|powershell|yaml|yml|toml)$/.test(lang) ? '#[^\\n]*' : '\\/\\/[^\\n]*'
  const re = new RegExp(`(\\/\\*[\\s\\S]*?\\*\\/|<!--[\\s\\S]*?-->|${line})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|\\b(${WORDS.join('|')})\\b`, 'g')
  let out = '', at = 0
  for (const m of text.matchAll(re)) { out += esc(text.slice(at, m.index)) + `<span class="${m[1] ? 'c' : m[2] ? 's' : 'k'}">${esc(m[0])}</span>`; at = m.index + m[0].length }
  return out + esc(text.slice(at))
}

// ---------- 특별한 묶음 ----------
const rows = text => text.split('\n').map(l => l.trim()).filter(Boolean)
function settings(text) { const set = {}, rest = []; for (const l of rows(text)) { const m = l.match(/^(제목|단위|설명):\s*(.*)$/); m ? set[m[1]] = m[2] : rest.push(l) } return { set, rest } }
/** 1040 → 1,040줄, 7.1 → 7.1 MB (한글 단위는 붙여 쓴다) */
const amount = (v, unit = '') => (/^\d{4,}$/.test(v) ? Number(v).toLocaleString('ko') : v) + (unit ? (/^[가-힣%]/.test(unit) ? '' : ' ') + unit : '')
const cells = l => { const on = l.startsWith('*'); return { on, c: l.replace(/^\*\s*/, '').split('|').map(x => x.trim()) } }

/** 막대: 이름 | 값 | 덧붙임. 줄 앞에 *를 붙이면 그 막대만 색이 든다 */
function bars(text) {
  const { set, rest } = settings(text), list = rest.map(cells), top = Math.max(...list.map(r => num(r.c[1]))) || 1, lead = list.some(r => r.on)
  return `<figure class="bars"><figcaption><strong>${esc(set['제목'] || '')}</strong>${set['설명'] ? `<span>${esc(set['설명'])}</span>` : ''}</figcaption><dl>${list.map(({ on, c }) => {
    const w = Math.max(.4, num(c[1]) / top * 78).toFixed(2)
    return `<div${on || !lead ? ' class="on"' : ''}><dt>${esc(c[0])}${c[2] ? `<small>${esc(c[2])}</small>` : ''}</dt><dd><svg width="100%" height="26" role="presentation"><rect y="6" width="${w}%" height="14" rx="4"/><rect y="6" width="${Math.min(2, w)}%" height="14"/><text x="${w}%" dx="10" y="18.5">${esc(amount(c[1], set['단위']))}</text></svg></dd></div>` }).join('')}</dl></figure>`
}
/** 비교: 두 그림을 겹쳐 놓고 경계를 움직인다 */
function versus(text, pictures) {
  const { set, rest } = settings(text); if (rest.length !== 2) throw new Error('비교 묶음에는 그림이 두 줄 있어야 합니다.')
  const [a, b] = rest.map(l => { const { c } = cells(l); return { name: c[0], alt: c[2] || c[0], ...find(pictures, c[1]) } })
  const img = (p, k) => `<img class="${k}" src="${p.src}"${p.srcset ? ` srcset="${p.srcset}" sizes="(min-width: 1120px) 1040px, 94vw"` : ''} width="${p.width}" height="${p.height}" alt="${esc(p.alt)}" loading="lazy" decoding="async">`
  return `<figure class="versus wide"><div class="pair">${img(a, 'a')}${img(b, 'b')}<input type="range" min="0" max="100" value="50" step="0.5" aria-label="${esc(a.name)}와 ${esc(b.name)} 그림의 경계 옮기기"></div><figcaption><span>${esc(a.name)}</span><span>${esc(b.name)}</span>${set['설명'] ? `<em>${esc(set['설명'])}</em>` : ''}</figcaption></figure>`
}
/** 흐름: '이름: 하나 > 둘 > 셋'. 괄호 안은 작은 설명 */
function flow(text) {
  return `<figure class="flow wide">${rows(text).map(l => {
    const on = l.startsWith('*'), i = l.indexOf(':'), name = l.slice(on ? 1 : 0, i).trim(), steps = l.slice(i + 1).split('>').map(s => s.trim()).filter(Boolean)
    return `<div${on ? ' class="on"' : ''}><strong class="lane">${esc(name)}</strong><ol>${steps.map(s => { const m = s.match(/^(\*?)\s*(.*?)(?:\s*\((.*)\))?$/); return `<li${m[1] ? ' class="key"' : ''}><strong>${esc(m[2])}</strong>${m[3] ? `<span>${esc(m[3])}</span>` : ''}</li>` }).join('')}</ol></div>` }).join('')}</figure>`
}
const find = (pictures, name) => { const p = pictures.get(decodeURIComponent(name || '')); if (!p) throw new Error(`그림 파일이 없습니다: ${name}`); return p }

const TUBE = /^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{11})(?:[?&].*)?$/

export function render(body, pictures = new Map()) {
  const ids = new Map()
  const figure = ({ href, title, text }) => {
    const wide = /^넓게:\s*/.test(text), alt = text.replace(/^넓게:\s*/, '')
    if (/^https?:/.test(href)) return `<figure${wide ? ' class="wide"' : ''}><img src="${esc(href)}" alt="${esc(alt)}" loading="lazy" decoding="async">${title ? `<figcaption>${esc(title)}</figcaption>` : ''}</figure>`
    const p = find(pictures, href)
    const media = p.video ? `<video src="${p.src}" aria-label="${esc(alt)}" controls loop muted playsinline preload="metadata"></video>`
      : `<img src="${p.src}"${p.srcset ? ` srcset="${p.srcset}" sizes="${wide ? '(min-width: 1120px) 1040px, 94vw' : '(min-width: 760px) 700px, 92vw'}"` : ''}${p.width ? ` width="${p.width}" height="${p.height}"` : ''} alt="${esc(alt)}" loading="lazy" decoding="async">`
    return `<figure${wide ? ' class="wide"' : ''}>${media}${title ? `<figcaption>${esc(title)}</figcaption>` : ''}</figure>`
  }
  const md = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens), h = Math.min(4, Math.max(2, depth)); let id = plain(html).trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'h'
        const n = ids.get(id) || 0; ids.set(id, n + 1); if (n) id += '-' + (n + 1)
        return `<h${h} id="${esc(id)}">${html}</h${h}>\n`
      },
      code({ text, lang }) {
        const kind = (lang || '').trim().split(/\s+/)[0]
        if (kind === '막대') return bars(text); if (kind === '비교') return versus(text, pictures); if (kind === '흐름') return flow(text)
        return `<pre><code>${paint(text, kind.toLowerCase())}</code></pre>\n`
      },
      paragraph({ tokens }) {
        const solid = tokens.filter(t => !(t.type === 'text' && !t.text.trim()) && t.type !== 'br')
        if (solid.length && solid.every(t => t.type === 'image')) return solid.length === 1 ? figure(solid[0]) : `<div class="photos wide">${solid.map(figure).join('')}</div>\n`
        if (solid.length === 1 && solid[0].type === 'link') { const m = solid[0].href.match(TUBE); if (m) return `<figure class="tube"><iframe src="https://www.youtube-nocookie.com/embed/${m[1]}" title="${esc(solid[0].text === solid[0].href ? 'YouTube 영상' : solid[0].text)}" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></figure>\n` }
        return `<p>${this.parser.parseInline(tokens)}</p>\n`
      },
      image: figure,
      link({ href, title, tokens }) { const html = this.parser.parseInline(tokens), out = /^https?:/.test(href); if (!/^(https?:|mailto:|#|\/|\.)/.test(href)) return html; return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${out ? ' rel="noopener"' : ''}>${html}</a>` },
      table(t) {
        const cell = (c, tag, i) => `<${tag}${t.align[i] === 'right' ? ' class="num"' : ''}${tag === 'th' ? ' scope="col"' : ''}>${this.parser.parseInline(c.tokens)}</${tag}>`
        return `<div class="scroll"><table><thead><tr>${t.header.map((c, i) => cell(c, 'th', i)).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map((c, i) => cell(c, 'td', i)).join('')}</tr>`).join('')}</tbody></table></div>\n`
      },
    },
  })
  return md.parse(body)
}
export { plain }
