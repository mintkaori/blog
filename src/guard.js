// 자동으로 조종되는 브라우저에는 글과 그림을 내리고 쪽 맨 끝의 부탁 글(scripts/ai-notice.mjs)만 남긴다. 놀이터의 src/ai-notice.js와 같은 일을 하고, driven은 글자까지 같다(놀이터의 npm test가 견준다).
// GitHub Pages로 바로 들어온 것도 여기서 가린다. 사람이 잘못 걸렸으면 '사람이에요, 계속할게요'를 누르면 되고 이 탭에서는 다시 묻지 않는다.
(() => {
  const KEY = 'ai-notice-ok', local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  const told = () => { try { return !!sessionStorage.getItem(KEY) } catch { return window.name === KEY } }
  const driven = () => {
    const n = navigator, ua = n.userAgent, data = n.userAgentData, seat = n.platform || '', names = o => Object.getOwnPropertyNames(o).join(), windows = /Windows NT/.test(ua)
    return n.webdriver === true || /Headless/.test(ua + JSON.stringify(data?.brands || ''))
      || /(?:^|,)(?:\$?cdc_|__(?:playwright|pw|puppeteer|webdriver|selenium|nightmare|fxdriver)|_phantom|callPhantom|domAutomation)/.test(names(window) + ',' + names(document))
      || (/Windows NT|Macintosh|X11/.test(ua) && (/webdriver/.test(names(n)) || (ua.match(/Chrome\/(\d+)/)?.[1] > 90 && !('webdriver' in n))))
      || (windows ? !!seat && !/^Win/.test(seat) || !!data?.platform && data.platform !== 'Windows' : /Android|iPhone/.test(ua) && /^(?:Win|Mac)/.test(seat))
  }
  if ((!local || location.search.includes('ai-notice')) && !/Googlebot|bingbot|Yeti|Daum|Lighthouse/i.test(navigator.userAgent) && driven() && !told()) {
    const words = document.querySelector('.ai-ask')
    if (words) {
      const card = document.createElement('dialog'), box = document.createElement('div'), go = document.createElement('button'); card.className = 'ai-card'; card.setAttribute('aria-label', words.getAttribute('aria-label')); box.innerHTML = words.innerHTML; go.type = 'button'; go.textContent = '사람이에요, 계속할게요'
      go.onclick = () => { try { sessionStorage.setItem(KEY, '1') } catch { window.name = KEY } location.reload() }
      card.append(box, go); document.body.replaceChildren(card); card.addEventListener('cancel', e => e.preventDefault()); card.showModal()
    }
  }
})()
