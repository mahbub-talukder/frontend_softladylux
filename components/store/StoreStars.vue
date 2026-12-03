<script setup lang="ts">
// SRS REV-03 (v1.12): star rating, shown on product cards, the product page and the reviews tab. Partial stars are
// drawn by clipping a filled row over an outline row, so 4.5 shows four and a half stars. Read-only by default;
// `input` turns it into a 1–5 radio group for the review form (arrow keys work, 44 px targets).
const props = withDefaults(defineProps<{ value?: number; size?: number; input?: boolean; label?: string }>(), { value: 0, size: 14, input: false, label: 'Rating' })
const model = defineModel<number>({ default: 0 })
const hover = ref(0)
const pct = computed(() => `${Math.max(0, Math.min(5, props.value)) * 20}%`)
const STAR = 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z'
const WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']
function key(e: KeyboardEvent) {
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); model.value = Math.min(5, (model.value || 0) + 1) }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); model.value = Math.max(1, (model.value || 1) - 1) }
}
</script>

<template>
  <div v-if="input" role="radiogroup" :aria-label="label" class="flex items-center gap-1" @keydown="key" @mouseleave="hover = 0">
    <button
      v-for="n in 5" :key="n" type="button" role="radio" :aria-checked="model === n" :aria-label="`${n} star${n > 1 ? 's' : ''}, ${WORDS[n]}`"
      :tabindex="(model || 1) === n ? 0 : -1" class="flex h-11 w-10 items-center justify-center transition-transform duration-150 hover:scale-110 active:scale-95"
      @click="model = n" @mouseenter="hover = n"
    >
      <svg :width="size" :height="size" viewBox="0 0 24 24" aria-hidden="true" class="transition-colors" :class="n <= (hover || model) ? 'text-gold' : 'text-field'"><path :d="STAR" fill="currentColor" /></svg>
    </button>
    <span class="ml-2 min-w-[80px] text-sm text-muted" aria-hidden="true">{{ WORDS[hover || model] }}</span>
  </div>
  <span v-else class="relative inline-flex shrink-0 align-middle" role="img" :aria-label="`${label}: ${value.toFixed(1)} out of 5`">
    <span class="flex gap-[1px] text-field" aria-hidden="true"><svg v-for="n in 5" :key="n" :width="size" :height="size" viewBox="0 0 24 24"><path :d="STAR" fill="currentColor" /></svg></span>
    <span class="absolute inset-y-0 left-0 flex gap-[1px] overflow-hidden text-gold" :style="{ width: pct }" aria-hidden="true"><svg v-for="n in 5" :key="n" :width="size" :height="size" viewBox="0 0 24 24" class="flex-none"><path :d="STAR" fill="currentColor" /></svg></span>
  </span>
</template>
