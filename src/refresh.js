const threshold = 104
const dragSlop = 8
const spinnerPreviewMs = 240

function canStart(target) {
  if (!(target instanceof Element) || target.closest('input, textarea, select, [contenteditable], [role="textbox"]') ||
      document.querySelector('dialog[open]') || document.documentElement.hasAttribute('data-docs-keyboard') ||
      window.scrollY > 1 || (window.visualViewport?.scale ?? 1) > 1 || window.getSelection()?.isCollapsed === false) return false

  // Leave nested scrollers in control when they can scroll up or contain overscroll.
  for (let element = target; element && element !== document.body; element = element.parentElement) {
    if (element.scrollHeight <= element.clientHeight + 1) continue
    const { overflowY, overscrollBehaviorY } = getComputedStyle(element)
    if (/^(auto|scroll|overlay)$/.test(overflowY) &&
        (element.scrollTop > 1 || /^(contain|none)$/.test(overscrollBehaviorY))) return false
  }
  return true
}

export function initRefresh() {
  const indicator = document.querySelector('[data-pull-refresh]')
  const button = document.querySelector('[data-page-refresh]')
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  document.documentElement.dataset.docsRefresh = ''
  let gesture
  let pendingRefresh

  function reset() {
    gesture = undefined
    delete indicator.dataset.state
    indicator.style.removeProperty('--pull-progress')
  }

  function reload(fromDrawer) {
    if (pendingRefresh) return
    const request = { href: location.href }
    pendingRefresh = request
    if (fromDrawer) {
      reset()
      button.setAttribute('aria-busy', 'true')
    } else {
      gesture = undefined
      indicator.dataset.state = 'refreshing'
      indicator.style.setProperty('--pull-progress', 1)
    }

    function reloadPage() {
      if (pendingRefresh !== request) return
      if (location.href === request.href) location.reload()
      else clearRefresh()
    }

    // Let the pull spinner turn after its first paint, before iOS starts navigation.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (pendingRefresh !== request) return
      if (fromDrawer || reducedMotion.matches) reloadPage()
      else window.setTimeout(reloadPage, spinnerPreviewMs)
    }))
  }

  function clearRefresh() {
    pendingRefresh = undefined
    button.removeAttribute('aria-busy')
    reset()
  }

  button.addEventListener('click', () => reload(true))
  document.addEventListener('touchstart', (event) => {
    if (pendingRefresh) return
    reset()
    if (event.touches.length !== 1 || !canStart(event.target)) return
    const { identifier, clientX, clientY } = event.touches[0]
    gesture = { identifier, clientX, clientY, href: location.href, pulling: false }
  }, { passive: true })

  document.addEventListener('touchmove', (event) => {
    if (!gesture) return
    const touch = event.touches[0]
    if (!event.cancelable || event.touches.length !== 1 || touch.identifier !== gesture.identifier ||
        location.href !== gesture.href) {
      reset()
      return
    }
    const dx = Math.abs(touch.clientX - gesture.clientX)
    const dy = touch.clientY - gesture.clientY
    if (!gesture.pulling) {
      if (Math.max(dx, Math.abs(dy)) < dragSlop) return
      if (dy <= dx || window.scrollY > 1) {
        reset()
        return
      }
      gesture.pulling = true
    }

    event.preventDefault()
    const progress = Math.min(1, Math.max(0, (dy - dragSlop) / (threshold - dragSlop)))
    indicator.dataset.state = dy >= threshold ? 'ready' : 'pulling'
    indicator.style.setProperty('--pull-progress', progress)
  }, { passive: false })

  document.addEventListener('touchend', (event) => {
    if (!gesture) return
    const touch = event.changedTouches[0]
    if (gesture.pulling && touch?.identifier === gesture.identifier && event.touches.length === 0 &&
        touch.clientY - gesture.clientY >= threshold && location.href === gesture.href) reload(false)
    else reset()
  }, { passive: true })

  document.addEventListener('touchcancel', () => {
    if (gesture) reset()
  }, { passive: true })
  window.addEventListener('pagehide', clearRefresh)
}
