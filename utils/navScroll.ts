// v1.12 smooth navigation (STF-UI-04): one pending scroll target per navigation, applied once, at the moment the new
// page enters (before paint). Restoring a saved position (Back) keeps trying for a short while, because a page whose
// content streams in (listings, product details) may not be tall enough on the first frame.
interface Target { top: number; left: number; hash?: string }
let pending: { target: Target; resolve: (v: { top: number; left: number } | { el: string; top: number }) => void } | null = null

export function queueScroll(target: Target, resolve: (v: { top: number; left: number } | { el: string; top: number }) => void) {
  pending?.resolve({ top: window.scrollY, left: window.scrollX }) // a newer navigation supersedes an unfinished one
  pending = { target, resolve }
}

export function applyQueuedScroll() {
  if (!pending) return
  const { target, resolve } = pending
  pending = null
  document.documentElement.style.overflow = '' // a dialog's scroll lock must never survive a navigation
  if (target.hash) { resolve({ el: target.hash, top: 0 }); return }
  const go = () => window.scrollTo({ top: target.top, left: target.left, behavior: 'instant' as ScrollBehavior })
  go()
  resolve({ top: target.top, left: target.left })
  if (target.top > 0) { // Back: wait (≤ 1.2 s) until the page is tall enough to reach the saved spot
    const until = performance.now() + 1200
    const retry = () => { if (Math.abs(window.scrollY - target.top) > 4 && performance.now() < until) { go(); requestAnimationFrame(retry) } }
    requestAnimationFrame(retry)
  }
}
