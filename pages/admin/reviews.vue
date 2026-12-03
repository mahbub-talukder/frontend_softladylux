<script setup lang="ts">
// SRS v1.12 ADM-15: customer review moderation (REV-01 reviews arrive as Pending). Approve makes a review public on the
// product page and counts it in the card stars (REV-02/REV-03); Reject hides it; Delete removes it. Bulk approve /
// reject for the selected rows. Every change is audit-logged by the API. Needs reviews.manage (Owner always has it).
import type { Dict, Paged } from '~/types/api'

definePageMeta({ layout: 'admin', permission: 'reviews.manage' })
const { api } = useApi()
type Status = 'pending' | 'approved' | 'rejected'
interface AdminReview { id: number; name: string; rating: number; comment: string; status: Status; created_at: string; moderated_at: string | null; product: { id: number; name: string; slug: string; image: string | null } }

const status = ref<Status | ''>('pending')
const q = ref('')
const rating = ref('')
const page = ref(1)
const selected = ref<number[]>([])
const { data, refresh, status: loadState } = await useAsyncData('admin-reviews', () => api<Paged<AdminReview> & { counts: Record<Status, number> }>('/admin/reviews/', {
  query: { status: status.value || undefined, q: q.value || undefined, rating: rating.value || undefined, page: page.value }
}), { watch: [status, rating, page] })
const pages = computed(() => Math.max(1, Math.ceil((data.value?.count ?? 0) / 20)))
const counts = computed(() => data.value?.counts ?? { pending: 0, approved: 0, rejected: 0 })
watch([status, rating], () => { page.value = 1; selected.value = [] })
let t: ReturnType<typeof setTimeout> | undefined
function onSearch() { clearTimeout(t); t = setTimeout(() => { page.value = 1; refresh() }, 300) }

const allIds = computed(() => data.value?.results.map((r) => r.id) ?? [])
const allChecked = computed(() => allIds.value.length > 0 && allIds.value.every((i) => selected.value.includes(i)))
function toggleAll() { selected.value = allChecked.value ? [] : [...allIds.value] }

const busyId = ref<number | null>(null)
async function act(r: AdminReview, action: 'approve' | 'reject') {
  busyId.value = r.id
  try {
    await api(`/admin/reviews/${r.id}/${action}/`, { method: 'POST', successMessage: action === 'approve' ? 'Review approved — now visible on the product page' : 'Review rejected' })
    await refresh()
  } catch { /* toast shown by api() */ } finally { busyId.value = null }
}
async function bulk(action: 'approve' | 'reject') {
  if (!selected.value.length) return
  try {
    const res = await api<Dict>('/admin/reviews/bulk/', { method: 'POST', body: { action, ids: selected.value } })
    useApi().toast.success(`${res.updated} review${res.updated === 1 ? '' : 's'} ${action === 'approve' ? 'approved' : 'rejected'}`)
    selected.value = []
    await refresh()
  } catch { /* toast shown by api() */ }
}
async function remove(r: AdminReview) {
  if (!confirm(`Delete the review by ${r.name}? This cannot be undone.`)) return // ADM-08
  try { await api(`/admin/reviews/${r.id}/`, { method: 'DELETE', successMessage: 'Review deleted' }); await refresh() } catch { /* toast shown */ }
}
const when = (d: string) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const TABS: [Status | '', string][] = [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']]
const badge: Record<Status, string> = { pending: 'bg-cream text-ink', approved: 'bg-ink text-bg', rejected: 'border border-border text-muted' }
</script>

<template>
  <section>
    <AdminHeading eyebrow="Catalogue" title="Customer reviews" />
    <p class="hint -mt-3 mb-5 max-w-2xl">New reviews wait here until you approve them. Approved reviews show on the product page and count towards the star rating on product cards.</p>

    <div class="tabs-scroll mb-4 flex overflow-x-auto border-b border-border" role="tablist" aria-label="Review status">
      <button v-for="[k, label] in TABS" :key="k" type="button" class="tab" :aria-pressed="status === k" @click="status = k">
        {{ label }}<span v-if="k" class="ml-2 inline-flex min-w-6 items-center justify-center rounded-full px-1.5 text-[11px]" :class="k === 'pending' && counts.pending ? 'bg-accent text-primary-contrast' : 'bg-cream text-ink'">{{ counts[k] }}</span>
      </button>
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <input v-model="q" type="search" class="inp !w-72 max-w-full" placeholder="Search name, text or product" aria-label="Search reviews" @input="onSearch">
      <select v-model="rating" class="inp !w-40" aria-label="Filter by rating"><option value="">All ratings</option><option v-for="n in [5, 4, 3, 2, 1]" :key="n" :value="String(n)">{{ n }} star{{ n > 1 ? 's' : '' }}</option></select>
      <div class="flex-1" />
      <label v-if="data?.results.length" class="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" :checked="allChecked" @change="toggleAll"> Select page</label>
    </div>

    <!-- Bulk bar -->
    <div v-if="selected.length" class="bulk sticky top-2 z-10 mb-4 flex flex-wrap items-center gap-3 bg-dark px-4 py-3 text-bg">
      <span class="text-sm">{{ selected.length }} selected</span>
      <div class="flex-1" />
      <button type="button" class="btn-secondary" @click="bulk('approve')">Approve</button>
      <button type="button" class="btn-secondary" @click="bulk('reject')">Reject</button>
      <button type="button" class="btn-secondary" @click="selected = []">Clear</button>
    </div>

    <p v-if="loadState === 'pending' && !data" class="hint">Loading reviews…</p>
    <ul v-else class="flex flex-col gap-3">
      <li v-for="r in data?.results" :key="r.id" class="flex gap-4 border border-border bg-surface p-4 transition-colors md:p-5" :class="selected.includes(r.id) ? 'border-ink' : ''">
        <input v-model="selected" type="checkbox" :value="r.id" class="mt-1 flex-none" :aria-label="`Select review by ${r.name}`">
        <NuxtLink :to="`/admin/products/${r.product.id}`" class="hidden h-[88px] w-[70px] flex-none overflow-hidden bg-cream sm:block" :aria-label="r.product.name">
          <NuxtImg v-if="r.product.image" format="webp" :src="mediaSrc(r.product.image)" alt="" width="70" height="88" class="h-full w-full object-cover" loading="lazy" />
        </NuxtLink>
        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StoreStars :value="r.rating" :size="15" :label="`${r.name}'s rating`" />
            <span class="text-sm font-semibold">{{ r.name }}</span>
            <span class="rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em]" :class="badge[r.status]">{{ r.status }}</span>
            <span class="hint ml-auto">{{ when(r.created_at) }}</span>
          </div>
          <a :href="`/product/${r.product.slug}`" target="_blank" rel="noopener" class="hint self-start hover:text-ink hover:underline">on {{ r.product.name }} ↗</a>
          <p class="whitespace-pre-line break-words text-[15px] leading-relaxed">{{ r.comment }}</p>
          <div class="mt-2 flex flex-wrap gap-2">
            <button v-if="r.status !== 'approved'" type="button" class="btn !h-10 !px-4" :disabled="busyId === r.id" @click="act(r, 'approve')">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>Approve
            </button>
            <button v-if="r.status !== 'rejected'" type="button" class="btn-secondary !h-10 !px-4" :disabled="busyId === r.id" @click="act(r, 'reject')">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>{{ r.status === 'approved' ? 'Unpublish' : 'Reject' }}
            </button>
            <button type="button" class="ml-auto inline-flex min-h-10 items-center px-2 text-xs font-medium uppercase tracking-[0.12em] text-muted hover:text-accent" @click="remove(r)">Delete</button>
          </div>
        </div>
      </li>
      <li v-if="!data?.results.length" class="border border-dashed border-border p-10 text-center text-muted">
        {{ status === 'pending' ? 'No reviews waiting. You are all caught up.' : 'No reviews here.' }}
      </li>
    </ul>
    <div v-if="pages > 1" class="mt-4 flex items-center gap-3"><button class="btn-secondary" :disabled="page <= 1" @click="page--">Previous</button><span class="hint">Page {{ page }} of {{ pages }}</span><button class="btn-secondary" :disabled="page >= pages" @click="page++">Next</button></div>
  </section>
</template>
