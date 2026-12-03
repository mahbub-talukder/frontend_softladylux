<script setup lang="ts">
// SRS v1.12 REV-01/REV-02: the product page's Reviews tab.
// - Summary: average, stars, count and a 5→1 breakdown (approved reviews only).
// - List: newest first, 6 at a time with "Show more".
// - Form: anyone may write one (name, 1–5 stars, comment). It is saved as pending; a dialog then says it appears once
//   the owner approves it (ADM-15). A hidden "website" field is a honeypot for bots.
import type { ReviewPage } from '~/types/api'

const props = defineProps<{ slug: string; productName: string }>()
const emit = defineEmits<{ summary: [rating: number, count: number] }>()
const { api, errorOf } = useApi()
const PAGE = 6

const data = ref<ReviewPage | null>(null)
const loading = ref(true)
const more = ref(false)
async function load(offset = 0) {
  const page = await api<ReviewPage>(`/products/${props.slug}/reviews/?limit=${PAGE}&offset=${offset}`).catch(() => null)
  if (!page) return
  if (offset && data.value) data.value.results.push(...page.results)
  else data.value = page
  emit('summary', page.rating, page.count)
}
onMounted(async () => { await load(); loading.value = false })
async function showMore() { more.value = true; await load(data.value?.results.length ?? 0); more.value = false }
const canMore = computed(() => !!data.value && data.value.results.length < data.value.count)

// ---- form
const open = ref(false)
const form = reactive({ name: '', rating: 0, comment: '', website: '' })
const errors = ref<Record<string, string>>({})
const busy = ref(false)
const thanks = ref(false)
const nameEl = ref<HTMLInputElement | null>(null)
function startWriting() { open.value = true; nextTick(() => nameEl.value?.focus()) }
function check() {
  const e: Record<string, string> = {}
  if (form.name.trim().length < 2) e.name = 'Enter your name.'
  if (!form.rating) e.rating = 'Choose 1 to 5 stars.'
  const c = form.comment.trim().length
  if (c < 10) e.comment = 'Write at least 10 characters.'
  else if (c > 1000) e.comment = 'Keep it under 1000 characters.'
  errors.value = e
  return !Object.keys(e).length
}
async function submit() {
  if (!check()) return
  busy.value = true
  try {
    await api(`/products/${props.slug}/reviews/`, { method: 'POST', body: { ...form, name: form.name.trim(), comment: form.comment.trim() } })
    Object.assign(form, { name: '', rating: 0, comment: '', website: '' })
    open.value = false
    thanks.value = true
    useTrack().push('review_submit')
  } catch (e) {
    const er = errorOf(e)
    errors.value = Object.fromEntries(Object.entries(er.fields).map(([k, v]) => [k, v.join(' ')]))
    if (!Object.keys(errors.value).length) errors.value = { form: er.status === 429 ? 'Too many reviews from this connection. Please try again later.' : er.message }
  } finally {
    busy.value = false
  }
}

const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')
const when = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const bar = (n: number) => `${data.value?.count ? Math.round((n / data.value.count) * 100) : 0}%`
</script>

<template>
  <div class="grid gap-10 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-16">
    <!-- Summary + call to action -->
    <aside class="flex flex-col gap-5 lg:sticky lg:top-28 lg:self-start">
      <div class="flex items-end gap-4">
        <span class="font-display text-[56px] leading-none">{{ (data?.rating ?? 0).toFixed(1) }}</span>
        <div class="flex flex-col gap-1.5 pb-1.5">
          <StoreStars :value="data?.rating ?? 0" :size="18" label="Average rating" />
          <span class="text-[13px] text-muted">{{ data?.count ?? 0 }} review{{ data?.count === 1 ? '' : 's' }}</span>
        </div>
      </div>
      <ul class="flex flex-col gap-2" aria-label="Rating breakdown">
        <li v-for="n in [5, 4, 3, 2, 1]" :key="n" class="flex items-center gap-3 text-[13px] text-body">
          <span class="w-3 tabular-nums">{{ n }}</span>
          <svg width="12" height="12" viewBox="0 0 24 24" class="text-gold" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z" fill="currentColor" /></svg>
          <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-cream"><span class="block h-full rounded-full bg-gold transition-[width] duration-700" :style="{ width: bar(data?.breakdown?.[n] ?? 0) }" /></span>
          <span class="w-6 text-right tabular-nums text-muted">{{ data?.breakdown?.[n] ?? 0 }}</span>
        </li>
      </ul>
      <button v-if="!open" type="button" class="btn-o w-full" data-track="review_open" @click="startWriting">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" /></svg>
        Write a review
      </button>
    </aside>

    <div class="flex min-w-0 flex-col gap-8">
      <!-- Form -->
      <Transition enter-active-class="transition duration-300 ease-out" enter-from-class="-translate-y-2 opacity-0" leave-active-class="transition duration-200" leave-to-class="opacity-0">
        <form v-if="open" class="flex flex-col gap-5 rounded-[14px] border border-border bg-surface p-5 md:p-7" novalidate aria-labelledby="review-form-title" @submit.prevent="submit">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 id="review-form-title" class="font-display text-[22px] leading-tight">Share your experience</h3>
              <p class="mt-1 text-[13px] text-muted">Reviewing {{ productName }}. Reviews appear after a quick check.</p>
            </div>
            <button type="button" class="-mr-2 -mt-1 flex h-11 w-11 flex-none items-center justify-center rounded-full hover:bg-cream" aria-label="Close review form" @click="open = false"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
          </div>
          <div class="fld">
            <label id="rv-rating">Your rating <span class="text-accent" aria-hidden="true">*</span></label>
            <StoreStars v-model="form.rating" input :size="26" label="Your rating" aria-labelledby="rv-rating" />
            <p v-if="errors.rating" class="err" role="alert">{{ errors.rating }}</p>
          </div>
          <div class="fld">
            <label for="rv-name">Your name <span class="text-accent" aria-hidden="true">*</span></label>
            <input id="rv-name" ref="nameEl" v-model="form.name" class="inp rounded-[8px]" maxlength="60" autocomplete="name" :aria-invalid="!!errors.name">
            <p v-if="errors.name" class="err" role="alert">{{ errors.name }}</p>
          </div>
          <div class="fld">
            <label for="rv-comment">Your review <span class="text-accent" aria-hidden="true">*</span></label>
            <textarea id="rv-comment" v-model="form.comment" class="inp rounded-[8px]" rows="4" maxlength="1000" placeholder="Fit, comfort, fabric… what should other shoppers know?" :aria-invalid="!!errors.comment" />
            <div class="flex justify-between gap-3"><p class="err" role="alert">{{ errors.comment }}</p><span class="text-xs tabular-nums text-muted">{{ form.comment.length }}/1000</span></div>
          </div>
          <!-- Honeypot: hidden from people and screen readers -->
          <div class="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true"><label>Website <input v-model="form.website" tabindex="-1" autocomplete="off"></label></div>
          <p v-if="errors.form" class="err" role="alert">{{ errors.form }}</p>
          <div class="flex flex-wrap gap-3">
            <button type="submit" class="btn btn-spin" :aria-busy="busy" :disabled="busy">Submit review</button>
            <button type="button" class="btn-o" @click="open = false">Cancel</button>
          </div>
        </form>
      </Transition>

      <!-- List -->
      <div v-if="loading" class="flex flex-col gap-4" aria-busy="true"><div v-for="n in 2" :key="n" class="h-24 animate-pulse rounded-[12px] bg-cream" /></div>
      <div v-else-if="!data?.count" class="flex flex-col items-center gap-3 rounded-[14px] border border-dashed border-border px-6 py-12 text-center">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" class="text-gold" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z" stroke-linejoin="round" /></svg>
        <p class="font-display text-xl">No reviews yet</p>
        <p class="max-w-sm text-sm text-muted">Bought this piece? Your words help other women choose with confidence.</p>
        <button v-if="!open" type="button" class="lnk" @click="startWriting">Be the first to review</button>
      </div>
      <ul v-else class="flex flex-col divide-y divide-border">
        <li v-for="r in data.results" :key="r.id" class="fade-in flex gap-4 py-6 first:pt-0">
          <span class="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-cream font-display text-[17px] text-ink" aria-hidden="true">{{ initials(r.name) }}</span>
          <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span class="text-[15px] font-medium">{{ r.name }}</span>
              <time :datetime="r.created_at" class="text-xs text-muted">{{ when(r.created_at) }}</time>
            </div>
            <StoreStars :value="r.rating" :size="13" :label="`${r.name}'s rating`" />
            <p class="mt-1 whitespace-pre-line break-words text-[15px] leading-[1.7] text-body">{{ r.comment }}</p>
          </div>
        </li>
      </ul>
      <button v-if="canMore" type="button" class="btn-o btn-spin self-center" :aria-busy="more" :disabled="more" @click="showMore">Show more reviews</button>
    </div>

    <!-- REV-01: confirmation popup -->
    <StoreDialog v-if="thanks" labelledby="review-thanks" overlay-class="items-center p-5" panel-class="buy-in w-full max-w-[420px] rounded-[18px] bg-bg p-7 text-center shadow-pop md:p-9" @close="thanks = false">
      <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-cream text-gold"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
      <h2 id="review-thanks" class="mt-5 font-display text-[26px] leading-tight">Thank you for your review</h2>
      <p class="mt-2 text-[15px] leading-relaxed text-body">It has been submitted and will appear once approved.</p>
      <button type="button" class="btn mt-6 w-full" data-autofocus @click="thanks = false">Continue shopping</button>
    </StoreDialog>
  </div>
</template>
