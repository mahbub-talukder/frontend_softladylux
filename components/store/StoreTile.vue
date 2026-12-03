<script setup lang="ts">
// A product/category/hero image area: the uploaded photo when there is one, otherwise the canvas's
// tinted tile with garment line art. Fixed aspect ratio, so nothing shifts while images load (UI-05).
// Task 2 (WEB-09): non-hero images stay <img> with object-fit: cover, so lazy loading, srcset and alt text
// keep working; the box (not the upload) sets the size. The hero uses a CSS background instead (HomeHero).
import { artKind, tileClass } from '~/utils/tiles'

const props = withDefaults(defineProps<{
  src?: string | null; alt?: string; ratio?: string; tileKey?: number | string; category?: string
  width?: number; height?: number; sizes?: string; eager?: boolean; artWidth?: string; tint?: string
  placeholder?: string // v1.12: an already-loaded smaller file of the same photo, shown until the sharp one arrives
}>(), { alt: '', ratio: '3/4', width: 480, height: 640, artWidth: '56%', placeholder: undefined })
const cls = computed(() => props.tint || tileClass(props.tileKey))
// v1.12 CAT-31: lets the product photo show a loader until the (possibly heavy) picture has arrived.
const emit = defineEmits<{ load: []; error: [] }>()
</script>

<template>
  <div class="relative overflow-hidden" :class="cls" :style="{ aspectRatio: ratio }">
    <img v-if="src && placeholder" :src="placeholder" alt="" aria-hidden="true" class="media-cover absolute inset-0 h-full w-full" decoding="sync">
    <NuxtImg v-if="src" format="webp" :src="mediaSrc(src)" :alt="alt" :width="width" :height="height" :sizes="sizes" :loading="eager ? 'eager' : 'lazy'" class="media-cover absolute inset-0 h-full w-full" @load="emit('load')" @error="emit('error')" />
    <div v-else class="absolute inset-0 flex items-center justify-center text-gold" aria-hidden="true">
      <div :style="{ width: artWidth }" class="transition-transform duration-[600ms] group-hover:scale-[1.06]"><StoreArt :kind="artKind(category)" /></div>
    </div>
    <slot />
  </div>
</template>
