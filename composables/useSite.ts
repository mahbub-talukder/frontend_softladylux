import type { Home, PublicSettings } from '~/types/api'

/** v1.12 speed fix: shared site data (settings, home, categories, footer pages) is fetched once per visit and reused
 * on client navigation. Without this, switching between pages with different layouts (home → product) re-mounted the
 * header/footer, refetched everything and held the new page until it all came back. A full reload still refreshes it. */
export const reuseFetched = (key: string, nuxtApp: ReturnType<typeof useNuxtApp>) => nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]

/** SRS SET-08: every company-specific value comes from the Settings API (server-rendered, shared key). */
export function useSiteSettings() {
  const { api } = useApi()
  return useAsyncData('site-settings', () => api<PublicSettings>('/settings/'), { getCachedData: reuseFetched })
}

/** SRS WEB-06: fixed home layout content from GET /home/. */
export function useHome() {
  const { api } = useApi()
  return useAsyncData('home', () => api<Home>('/home/'), { getCachedData: reuseFetched })
}

/** SRS CAT-01 / CAT-17: active categories with nested sub-categories and counts. */
export function useCategories() {
  const { api } = useApi()
  return useAsyncData('categories', () => api<import('~/types/api').PublicCategory[]>('/categories/'), { getCachedData: reuseFetched })
}
