<script setup lang="ts">
// Design: SizeGuide board. SRS CAT-08. The content lives in StoreSizeGuide (also used in the product-page dialog).
// SEO copy v1 (docs/seo-copy.md)
useSeoMeta({ title: 'Bra Size Guide & Calculator', description: 'Find your bra size in two minutes with our measuring guide and size calculator. Band and cup charts for every SoftLadyLux style.' })
definePageMeta({ bleed: true }) // edge-to-edge in the shared storefront layout (v1.12: no layout switch, header stays mounted)
</script>

<template>
  <StoreSizeGuide />
</template>
