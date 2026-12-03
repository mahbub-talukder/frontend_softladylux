<script setup lang="ts">
// v1.12 smooth navigation: as the new page is inserted (before it is painted) the page transition
// - applies the queued scroll (top, or the saved spot on Back): utils/navScroll.ts, app/router.options.ts;
// - switches the shared storefront layout between edge-to-edge and padded (layouts/default.vue), so the outgoing page
//   never picks up the incoming page's padding for a frame.
const router = useRouter()
const bleed = usePageBleed()
const transition = {
  name: 'page', mode: 'out-in' as const,
  onBeforeEnter: () => { bleed.value = !!router.currentRoute.value.meta.bleed; applyQueuedScroll() }
}
</script>

<template>
  <NuxtLayout>
    <NuxtPage :transition="transition" />
  </NuxtLayout>
</template>
