// 글머리(맨 위 --- 사이의 제목과 날짜)를 읽고 쓴다. 글쓰기 화면(브라우저)에서도 함께 쓴다.
const KEYS = { '제목': 'title', '날짜': 'date', '요약': 'summary', '고침': 'updated', title: 'title', date: 'date', summary: 'summary', updated: 'updated' }
/** 나은이의 독서감상문과 그림에만 있는 것. 적혀 있을 때만 읽고 쓴다 */
const MORE = [['책', 'book'], ['지은이', 'author'], ['별점', 'rating'], ['표지', 'cover'], ['링크', 'link'], ['앨범', 'album']]
const EXTRA = Object.fromEntries(MORE.flatMap(([ko, en]) => [[ko, en], [en, en]]))

/** '이름: 값'과 본문을 나눈다 */
export function parse(text) {
  const m = text.replace(/^﻿/, '').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/); if (!m) throw new Error('글머리(--- 사이의 제목과 날짜)가 없습니다.')
  const head = {}, more = {}
  for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i < 0) continue; const name = line.slice(0, i).trim(), value = line.slice(i + 1).trim(); if (KEYS[name]) head[KEYS[name]] = value; else if (EXTRA[name] && value) more[EXTRA[name]] = value }
  return { title: head.title || '', date: head.date || '', summary: head.summary || '', updated: head.updated || '', ...more, body: m[2].trim() }
}
const flat = s => String(s ?? '').replace(/\s+/g, ' ').trim()
export const compose = p => ['---', `제목: ${flat(p.title)}`, `날짜: ${p.date}`, `요약: ${flat(p.summary)}`, ...(p.updated ? [`고침: ${p.updated}`] : []), ...MORE.filter(([, en]) => flat(p[en])).map(([ko, en]) => `${ko}: ${flat(p[en])}`), '---', '', String(p.body ?? '').trim(), ''].join('\n')

export function check(p) {
  if (!p.title) throw new Error('제목이 없습니다.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date) || Number.isNaN(Date.parse(p.date))) throw new Error('날짜는 2026-12-13처럼 적어 주세요.')
  return p
}
