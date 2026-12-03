import type { RouterConfig } from '@nuxt/schema'
import { applyQueuedScroll, queueScroll } from '~/utils/navScroll'

// SRS v1.11 STF-UI-04, reworked v1.12 (smooth navigation): opening a page starts at the top; back/forward restores the
// saved position. The scroll is applied at the exact moment the new page is inserted (app.vue → onBeforeEnter of the
// page transition, before it is painted), so the new page is never seen part-way down at the old page's position
// and then jumping. `page:finish` is a fallback for navigations that run no transition.
export default <RouterConfig>{
  scrollBehavior(to, from, savedPosition) {
    if (to.path === from.path && to.hash) return { el: to.hash, behavior: 'smooth' }
    if (to.path === from.path) return false // query-only changes (filters, pages) keep the place
    const nuxtApp = useNuxtApp()
    return new Promise((resolve) => {
      queueScroll(savedPosition ? { top: savedPosition.top, left: savedPosition.left } : { top: 0, left: 0, hash: to.hash || undefined }, resolve)
      nuxtApp.hooks.hookOnce('page:finish', () => { requestAnimationFrame(applyQueuedScroll) })
    })
  }
}
