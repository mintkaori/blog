import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply, clean, toyBox } from '../src/naeun-write/likes.js'

const link = { kind: 'link', title: '눈', url: 'https://snow.example/', date: '2026-12-27' }
const press = (apps, turn, first = { toys: ['a', 'b'], seen: ['a', 'b', 'c'] }) => ({ apps, first, turn: new Map(Object.entries(turn)) })

test('놀이 상자: 고른 뒤에 나온 앱은 맨 앞에 저절로 들고, 고르지 않은 앱과 없어진 앱은 보이지 않는다', () => {
  assert.deepEqual(toyBox(['new2', 'new1', 'a', 'b', 'c'], ['b', 'a', 'gone'], ['a', 'b', 'c']), ['new2', 'new1', 'b', 'a'])
  assert.deepEqual(toyBox(['new', 'a', 'b'], ['a'], ['new', 'a', 'b']), ['a'], '뺀 앱은 다시 나오지 않는다'); assert.deepEqual(toyBox(['new', 'a'], ['a', 'new'], ['a']), ['a', 'new'], '차례를 정한 앱은 그 자리에')
  assert.deepEqual(toyBox(['new', 'a'], [], ['a']), ['new'], '모두 뺀 뒤에도 새 앱은 든다')
})
test('놀이 상자에서 누른 것만 얹는다', () => {
  // 새 앱이 저절로 든 채로 다른 앱을 넣으면, 새 앱도 고른 것이 된다
  assert.deepEqual(apply({ toys: ['b', 'a'], links: [link] }, press(['new', 'a', 'b', 'c'], { c: true })), { toys: ['new', 'b', 'a', 'c'], seen: ['a', 'b', 'c', 'new'], links: [link] })
  // 새 앱을 빼면 빠진 채로 남고, 다시 넣으면 맨 뒤에 든다
  const off = apply({ toys: ['a'], links: [] }, press(['new', 'a', 'b', 'c'], { new: false })); assert.deepEqual(off.toys, ['a']); assert.deepEqual(toyBox(['new', 'a', 'b', 'c'], off.toys, off.seen), ['a'])
  assert.deepEqual(apply(off, press(['new', 'a', 'b', 'c'], { new: true })).toys, ['a', 'new']); assert.deepEqual(apply({ links: [] }, press(['a', 'b', 'c'], { a: false })).toys, ['b'], '처음 고르는 때에는 처음 골라 둔 것에서 시작한다')
})
test('오래 열어 둔 화면에서 눌러도 그 사이에 나온 앱과 다른 기기에서 고른 것이 남는다', () => {
  const now = { toys: ['new', 'a'], seen: ['a', 'b', 'c', 'new', 'later'], links: [] }, after = apply(now, press(['a', 'b', 'c'], { b: true, c: false }))
  assert.deepEqual(after.toys, ['new', 'a', 'b'], '이 화면에 없던 앱도 빠지지 않는다'); assert(after.seen.includes('later'), '다른 기기에서 본 앱은 본 것으로 남는다')
  const old = apply({ toys: ['a'], seen: ['a', 'b', 'c'], links: [] }, press(['a', 'b', 'c'], { b: true })); assert.deepEqual(toyBox(['new', 'a', 'b', 'c'], old.toys, old.seen), ['new', 'a', 'b'], '이 화면이 몰랐던 앱은 새 앱으로 남는다')
})
test('기준을 모르는 옛 놀이터에서 누르면 고른 것만 적는다. 놀이터가 새로 올라오면 그때 새 앱이 든다', () => {
  const after = apply({ toys: ['a'], links: [] }, press(['new', 'a', 'b'], { b: true }, { toys: ['a'] })); assert.deepEqual(after, { toys: ['a', 'b'], links: [] }); assert.deepEqual(toyBox(['new', 'a', 'b'], after.toys, ['a', 'b']), ['new', 'a', 'b'])
})
test('좋아하는 것을 담고 빼도 놀이 상자의 기록이 남고, 앱 목록이 받는 이름표는 모두 받는다', () => {
  const d = { toys: ['a'], seen: ['a', 'App_2'], links: [] }, more = apply(d, { add: link }); assert.deepEqual(more, { ...d, links: [link] }); assert.deepEqual(apply(more, { del: link.url }), d)
  assert.deepEqual(clean({ toys: ['a', 'a', 'App_2', '<b>', 3, 'x'.repeat(81)], links: [] }), { toys: ['a', 'App_2'], links: [] }); assert.deepEqual(clean({}), { links: [] })
})
