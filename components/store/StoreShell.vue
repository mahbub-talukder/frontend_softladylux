<script setup lang="ts">
import { BRAND, canonicalOf, siteOrigin, withBrand } from '~/utils/seo'
defineProps<{ bleed?: boolean }>()

// Storefront shell: header + footer read from the Settings API (SET-08). `bleed` pages (home) run
// edge to edge and place their own 1320px containers; all others sit in one (DesignSystem grid).
const { data: s } = await useSiteSettings()
const url = useRequestURL()
const route = useRoute()
const sizeFinder = useSizeFinder()
// A page change closes the dialog (e.g. "Shop in 32B" from inside it).
const buy = useBuyDialog() // CAT-12 (v1.11): one Buy dialog for all cards
watch(() => route.fullPath, () => { sizeFinder.hide(); buy.close() })
// Read once in setup: composables like useRuntimeConfig() must not run lazily inside computed().
const origin = siteOrigin(useRuntimeConfig().public.siteUrl as string, url.host, url.protocol.replace(':', ''))
useHead({
  // SEO copy v1: every storefront title ends with the brand ("Bras Online in Bangladesh | SoftLadyLux").
  titleTemplate: (t?: string) => withBrand(t, s.value?.company_name || BRAND),
  link: () => [...(s.value?.favicon ? [{ key: 'favicon', rel: 'icon', href: s.value.favicon.url }] : []), { rel: 'canonical', href: canonicalOf(origin, route.path) }]
})
// Open Graph defaults from Settings (SET-04); pages override title/description/image.
useSeoMeta({
  ogUrl: () => canonicalOf(origin, route.path), ogLocale: 'en_BD',
  ogSiteName: () => s.value?.company_name, ogType: 'website', twitterCard: 'summary_large_image',
  ogImage: () => (s.value?.seo_share_image ? origin + s.value.seo_share_image.url : undefined),
  description: () => s.value?.seo_description || s.value?.tagline || undefined, ogDescription: () => s.value?.seo_description || undefined
})
</script>

<template>
  <div class="min-h-screen bg-bg text-ink">
    <!-- v1.12: slim progress bar for any storefront page change that takes more than a moment (fast ones never show it) -->
    <NuxtLoadingIndicator color="var(--color-accent)" error-color="var(--color-accent)" :height="2" :throttle="150" />
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-surface focus:p-3">Skip to content</a>
    <StoreHeader />
    <main id="main" tabindex="-1" class="outline-none" :class="bleed ? '' : 'wrap py-6 md:py-9'"><slot /></main>
    <StoreFooter />
    <ClientOnly><StoreFloatingCart /></ClientOnly> <!-- cart lives in localStorage: client-only avoids a hydration mismatch -->
    <StoreBottomNav />
    <StoreCookieBanner />
    <StoreBuyDialog v-if="buy.product.value" :key="buy.product.value.id" :product="buy.product.value" @close="buy.close()" />
    <StoreSizeModal v-if="sizeFinder.open.value" @close="sizeFinder.hide()" />
  </div>
</template>
