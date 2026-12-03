<script setup lang="ts">
// SRS v1.12 CAT-33: the owner's colour library (name + swatch). The product form shows these as one-click colour chips,
// so the same colour is not typed and matched again for every product. Saved products keep their own swatch: editing or
// deleting a library colour never changes a product that already uses it. products.view reads, products.manage writes.
import { NEUTRAL_SWATCH } from '~/utils/variantPresets'
import type { Dict } from '~/types/api'

definePageMeta({ layout: 'admin', permission: 'products.view' })
const auth = useAuthStore()
const canEdit = computed(() => auth.can('products.manage'))
const { api } = useApi()
interface Swatch { id?: number; name: string; hex: string; sort: number; is_active: boolean }

const list = ref<Swatch[]>([])
async function load() { list.value = await api<Swatch[]>('/admin/colours/') }
await load()

// ---- add
const draft = reactive({ name: '', hex: NEUTRAL_SWATCH })
const addErr = ref('')
const adding = ref(false)
async function add() {
  addErr.value = ''
  const name = draft.name.trim()
  if (!name) { addErr.value = 'Enter a colour name.'; return }
  if (list.value.some((s) => s.name.toLowerCase() === name.toLowerCase())) { addErr.value = `"${name}" is already in the library.`; return }
  adding.value = true
  try {
    await api('/admin/colours/', { method: 'POST', body: { name, hex: draft.hex, sort: list.value.length, is_active: true }, successMessage: `${name} added` })
    draft.name = ''
    await load()
  } catch (e) { addErr.value = useApi().errorOf(e).flat.join(' ') } finally { adding.value = false }
}

// ---- inline edit (saved on change / blur)
async function save(s: Swatch, patch: Partial<Swatch>) {
  const before = { ...s }
  Object.assign(s, patch)
  try {
    const out = await api<Swatch>(`/admin/colours/${s.id}/`, { method: 'PATCH', body: patch })
    Object.assign(s, out)
  } catch { Object.assign(s, before) }
}
function rename(s: Swatch, e: Event) {
  const v = (e.target as HTMLInputElement).value.trim()
  if (v && v !== s.name) save(s, { name: v })
  else (e.target as HTMLInputElement).value = s.name
}
async function remove(s: Swatch) {
  if (!confirm(`Remove "${s.name}" from the colour library? Products that already use it keep their colour.`)) return // ADM-08
  try { await api(`/admin/colours/${s.id}/`, { method: 'DELETE', successMessage: `${s.name} removed` }); await load() } catch { /* toast */ }
}
async function move(i: number, d: number) {
  const j = i + d
  if (j < 0 || j >= list.value.length) return
  const next = [...list.value]
  ;[next[i], next[j]] = [next[j]!, next[i]!]
  list.value = next
  try { list.value = await api<Swatch[]>('/admin/colours/reorder/', { method: 'POST', body: { ids: next.map((s) => s.id) } as Dict }) } catch { await load() }
}
const active = computed(() => list.value.filter((s) => s.is_active).length)
</script>

<template>
  <section>
    <AdminHeading eyebrow="Catalogue" title="Colour library" />
    <p class="hint -mt-3 mb-6 max-w-2xl">Colours you use often. They appear as ready-made chips on the product form, so you pick them with one click instead of re-entering the name and swatch for every product. You can still add a one-off custom colour on the product form.</p>

    <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div class="card !gap-0 !p-0">
        <div class="flex items-center justify-between border-b border-border px-5 py-4"><span class="cap">{{ list.length }} colours · {{ active }} shown on the product form</span></div>
        <ul class="divide-y divide-border">
          <li v-for="(s, i) in list" :key="s.id" class="flex items-center gap-3 px-5 py-3" :class="s.is_active ? '' : 'opacity-55'">
            <label class="relative h-10 w-10 flex-none cursor-pointer overflow-hidden rounded-full ring-1 ring-ink/20 transition-transform hover:scale-105" :title="canEdit ? 'Change swatch' : s.hex" :style="{ backgroundColor: s.hex }">
              <input type="color" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" :value="s.hex.toLowerCase()" :disabled="!canEdit" :aria-label="`${s.name} swatch`" @change="save(s, { hex: ($event.target as HTMLInputElement).value })">
            </label>
            <input class="inp !h-10 min-w-0 flex-1" :value="s.name" maxlength="40" :readonly="!canEdit" :aria-label="`Name of ${s.name}`" @change="rename(s, $event)" @keydown.enter="($event.target as HTMLInputElement).blur()">
            <code class="hidden w-20 text-xs text-muted sm:block">{{ s.hex }}</code>
            <template v-if="canEdit">
              <label class="flex min-h-10 items-center gap-1.5 text-xs" :title="s.is_active ? 'Shown on the product form' : 'Hidden from the product form'"><input type="checkbox" :checked="s.is_active" @change="save(s, { is_active: ($event.target as HTMLInputElement).checked })"> Show</label>
              <div class="flex">
                <button type="button" class="h-10 w-9 text-muted hover:text-ink disabled:opacity-30" :disabled="i === 0" :aria-label="`Move ${s.name} up`" @click="move(i, -1)">↑</button>
                <button type="button" class="h-10 w-9 text-muted hover:text-ink disabled:opacity-30" :disabled="i === list.length - 1" :aria-label="`Move ${s.name} down`" @click="move(i, 1)">↓</button>
              </div>
              <button type="button" class="flex h-10 w-10 items-center justify-center text-muted hover:text-accent" :aria-label="`Remove ${s.name}`" @click="remove(s)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg></button>
            </template>
          </li>
          <li v-if="!list.length" class="p-8 text-center text-muted">No colours yet. Add your first one.</li>
        </ul>
      </div>

      <form v-if="canEdit" class="card self-start" novalidate @submit.prevent="add">
        <h2 class="text-2xl">Add a colour</h2>
        <div class="flex items-end gap-3">
          <label class="relative h-[46px] w-[46px] flex-none cursor-pointer overflow-hidden rounded-full ring-1 ring-ink/20" :style="{ backgroundColor: draft.hex }" title="Pick the swatch">
            <input v-model="draft.hex" type="color" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="New colour swatch">
          </label>
          <div class="fld flex-1"><label for="new-colour">Name</label><input id="new-colour" v-model="draft.name" class="inp" maxlength="40" placeholder="e.g. Dusty Rose" @input="addErr = ''"></div>
        </div>
        <p class="hint">Click the circle to pick the exact shade.</p>
        <p v-if="addErr" class="err" role="alert">{{ addErr }}</p>
        <button type="submit" class="btn btn-spin" :aria-busy="adding" :disabled="adding">Add to library</button>
      </form>
    </div>
  </section>
</template>
