// 글방의 움직임: 마침표 따라가기, 쪽 사이 잇기, 두 그림 비교
(() => {
  const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)'), $$ = s => [...document.querySelectorAll(s)], path = u => new URL(u, location.href).pathname
  let rest, now, timer

  // 마침표가 가리킨 이름 끝으로 폴짝 옮겨 간다
  const move = to => {
    if (!to || to === now) return; const a = now.querySelector('.dot').getBoundingClientRect(); now.classList.remove('here'); to.classList.add('here'); now = to
    const dot = to.querySelector('.dot'), b = dot.getBoundingClientRect(); if (calm.matches || !dot.animate || !a.width) return
    const x = a.left + a.width / 2 - b.left - b.width / 2, y = a.bottom - b.bottom, k = a.width / b.width, far = Math.hypot(x, y), hop = Math.min(90, 14 + far * .2)
    dot.animate([{ transform: `translate(${x}px, ${y}px) scale(${k})`, easing: 'cubic-bezier(.2, .6, .5, 1)' }, { transform: `translate(${x * .46}px, ${Math.min(y * .4, 0) - hop + Math.max(0, y * .2)}px) scale(${(k + 1) / 2})`, offset: .46, easing: 'cubic-bezier(.5, 0, .8, .6)' }, { transform: 'none' }], { duration: Math.min(620, 300 + far * .32) })
  }
  const ready = () => {
    rest = now = document.querySelector('.here') || document.querySelector('.name'); now.classList.add('here')
    for (const a of $$('[data-dot]')) {
      const on = () => { clearTimeout(timer); move(a) }, off = () => { clearTimeout(timer); timer = setTimeout(() => move(rest), 260) }
      a.addEventListener('pointerenter', e => e.pointerType === 'mouse' && on()); a.addEventListener('pointerleave', e => e.pointerType === 'mouse' && off())
      a.addEventListener('focus', () => a.matches(':focus-visible') && on()); a.addEventListener('blur', off)
    }
  }
  // 두 그림의 경계. 글쓰기 미리보기에서 나중에 생긴 것에도 듣는다
  document.addEventListener('input', e => { const pair = e.target.closest?.('.pair'); if (pair) pair.style.setProperty('--at', e.target.value + '%') })
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', ready) : ready()

  // 누른 이름이 다음 쪽의 제목으로, 돌아갈 때는 제목이 그 이름으로 이어진다
  const link = url => url && $$('a[data-dot]').find(a => path(a.href) === path(url))
  const tie = (a, on) => { const h = document.querySelector('h1.here, h1.was'); if (h) { h.classList.toggle('here', !on); h.classList.toggle('was', on) } $$('.here').forEach(e => e !== h && e.classList.toggle('here', !on)); a.classList.toggle('here', on); a.style.viewTransitionName = on ? 'title' : '' }
  // 이어지는 전환이 도중에 그만두어도(글쓰기처럼 전환이 없는 쪽으로 갈 때) 조용히 넘어간다
  const hush = v => { for (const p of [v.ready, v.updateCallbackDone, v.finished]) p?.catch?.(() => 0) }
  addEventListener('pageswap', e => { if (!e.viewTransition) return; hush(e.viewTransition); const a = link(e.activation?.entry?.url); if (a && !a.matches('.name')) { $$('.here').forEach(h => h.classList.remove('here')); a.classList.add('here'); a.style.viewTransitionName = 'title' } })
  addEventListener('pagereveal', async e => { if (!e.viewTransition) return; hush(e.viewTransition); const a = link(window.navigation?.activation?.from?.url); if (!a || a.matches('.name')) return; tie(a, true); await e.viewTransition.finished.catch(() => 0); tie(a, false); rest = now = document.querySelector('.here') || document.querySelector('.name'); now.classList.add('here') })
  // 되돌아온 쪽(bfcache)은 처음 모습으로
  // 민트쌤 기기(글쓰기에서 등록한 기기)에서는 이 자리에서 쓰고 고친다. 손님은 아무것도 더 받지 않는다
  const { pen } = document.currentScript?.dataset || {}
  try { if (pen && localStorage.getItem('mint-owner') === '1') import(pen).catch(() => 0) } catch {}
  addEventListener('pageshow', e => { if (!e.persisted || !rest) return; $$('.here').forEach(h => h.classList.remove('here')); $$('a[data-dot]').forEach(a => { a.style.viewTransitionName = '' }); rest.classList.add('here'); now = rest })
})()
