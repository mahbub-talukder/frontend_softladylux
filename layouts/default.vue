<script setup lang="ts">
// Storefront layout. v1.12 smooth navigation: every storefront page uses this one layout, so the header, footer and
// their data stay mounted across page changes. Edge-to-edge pages (home, listings…) set `definePageMeta({ bleed: true })`
// instead of switching to a separate layout, which used to tear down and rebuild the whole shell on every switch.
const bleed = usePageBleed()
</script>

<template>
  <StoreShell :bleed="bleed"><slot /></StoreShell>
</template>
