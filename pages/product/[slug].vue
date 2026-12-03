<script setup lang="ts">
// Design: Product board. SRS CAT-11 (gallery, variant selectors, live price + availability,
// details tabs, delivery info from Settings, related), CAT-13 (out-of-stock visible but disabled),
// CAT-22 (breadcrumb Home > Category > Sub-category), CRT-02 (Add to bag, quantity 1-10).
// v1.12: CAT-28 (swatches never blank), CAT-29 (Add to Bag + Checkout Now with icons, then delivery charges and
// WhatsApp / Call right below), CAT-30 (detail sections open independently), CAT-31 (swipe gallery, zoom kept),
// CAT-32 + REV-01..03 (Reviews / Order policy tabs, stars under the title).
// Instant open (v1.12): client navigation never waits for the API. The page paints at once from the clicked card
// (useProductPreview) or as a skeleton, and fills in when the full product arrives. The server still renders the
// complete page (SEO).
import type { ProductDetail, ProductVariant, StaticPage } from '~/types/api'
import { breadcrumbJsonLd, ldScript, productDescription, productJsonLd, productTitle, RETURN_DAYS, siteOrigin } from '~/utils/seo'

const route = useRoute()
const { api } = useApi()
const slug = String(route.params.slug)
const previews = useProductPreview()
// Reuses the request a card started on hover / touch (prefetch), else fetches now.
const product = useLazyAsyncData(`product-${slug}`, () => previews.take(slug) ?? api<ProductDetail>(`/products/${slug}/`))
// Server: wait, so the HTML is complete (SEO) and a missing product is a real 404. Client: don't wait (instant open).
if (import.meta.server) await product
const { data: full, error } = product
if (import.meta.server && (error.value || !full.value)) throw createError({ statusCode: 404, statusMessage: 'Product not found' })
watch(error, (e) => { if (e) showError({ statusCode: 404, statusMessage: 'Product not found' }) })
const fromCard = previews.preview(slug)
const cardPhoto = previews.cardPhoto(slug) // v1.12: the card's photo file, shown while the sharp one loads
const p = computed<ProductDetail | null>(() => full.value ?? fromCard)
const loadingFull = computed(() => !full.value)
const { data: s } = await useSiteSettings()

const reqUrl = useRequestURL()
const origin = siteOrigin(useRuntimeConfig().public.siteUrl as string, reqUrl.host, reqUrl.protocol.replace(':', ''))
// SEO copy v1 (docs/seo-copy.md): "Jelly Bra Price in Bangladesh | SoftLadyLux"; the admin SEO fields win.
useSeoMeta({
  title: () => (p.value ? productTitle(p.value) : undefined), description: () => (p.value ? productDescription(p.value) : undefined),
  ogTitle: () => (p.value ? productTitle(p.value) : undefined), ogDescription: () => (p.value ? productDescription(p.value) : undefined),
  ogImage: () => (p.value?.image ? origin + p.value.image.url : undefined), ogImageAlt: () => p.value?.image?.alt_text || p.value?.name,
  ogType: 'website'
})
// §9 SEO: Product (brand, all images, price range, delivery fees, return window) and BreadcrumbList structured data,
// plus product price meta for link previews.
useHead({
  meta: computed(() => (full.value ? [
    { property: 'product:price:amount', content: Number(full.value.price).toFixed(2) },
    { property: 'product:price:currency', content: 'BDT' },
    { property: 'product:availability', content: full.value.sold_out ? 'out of stock' : 'in stock' }
  ] : [])),
  script: computed(() => (full.value ? [
    { type: 'application/ld+json', innerHTML: ldScript(productJsonLd(origin, full.value, origin, {
      brand: s.value?.company_name, feeInsideDhaka: s.value?.delivery_fee_inside_dhaka, feeOutsideDhaka: s.value?.delivery_fee_outside_dhaka, returnDays: RETURN_DAYS
    })) },
    { type: 'application/ld+json', innerHTML: ldScript(breadcrumbJsonLd(origin, full.value)) }
  ] : []))
})

const colours = computed(() => {
  // CAT-28: prefer a variant that has a hex, and never hand an empty value to the swatch
  const seen = new Map<string, string>()
  for (const v of p.value?.variants ?? []) if (v.color_name && (!seen.get(v.color_name) || v.color_hex)) seen.set(v.color_name, v.color_hex)
  return [...seen].map(([name, hex]) => ({ name, hex: swatch(hex, name) }))
})
const colour = ref(colours.value[0]?.name ?? '')
watch(colours, (c) => { if (!colour.value && c[0]) colour.value = c[0].name }) // skeleton → data
const size = ref('')
const sizes = computed(() => (p.value?.variants ?? []).filter((v) => !colour.value || v.color_name === colour.value))
const chosen = computed<ProductVariant | undefined>(() =>
  sizes.value.find((v) => v.size_label === size.value) ?? (sizes.value.length === 1 && !sizes.value[0].size_label ? sizes.value[0] : undefined))
const price = computed(() => chosen.value?.price ?? p.value?.price ?? '0')
// Keep the chosen size when the new colour has it in stock (colour can now change while swiping photos).
watch(colour, () => { if (!sizes.value.some((v) => v.size_label === size.value && v.in_stock)) size.value = '' })

// CAT-11: In stock / Only N left / Out of stock
const availability = computed(() => {
  const v = chosen.value
  if (!v) return ''
  if (!v.in_stock) return 'Out of stock'
  return v.low_stock_left ? `Only ${v.low_stock_left} left` : 'In stock'
})
// Gallery in the owner's order. CAT-31 (v1.12): photo and colour stay in step (useColourGallery): picking a colour
// shows its photo; swiping / arrows / keys (both directions, wrapping) onto another colour's photo select that colour.
const gallery = computed(() => p.value?.images ?? [])
const { active, pickColour, step } = useColourGallery(gallery, colour, computed(() => colours.value.map((c) => c.name)), (c) => { colour.value = c })
// Keep the active thumbnail in view on the phone thumb strip.
const thumbs = ref<HTMLElement | null>(null)
watch(active, (i) => { thumbs.value?.children[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }) })

const cart = useCartStore()
const qty = ref(1)
const added = ref('')
const needSize = ref(false)
const busy = ref(false)
const sizeFinder = useSizeFinder() // CAT-08: size chart dialog (rendered once by StoreShell)
function addToBag(): boolean {
  const v = chosen.value
  if (!v) { needSize.value = true; return false }
  needSize.value = false
  const status = cart.add({
    variant: v.id, quantity: qty.value, addedAt: Date.now(), name: p.value!.name,
    label: [v.color_name, v.size_label].filter(Boolean).join(' / '), sku: v.sku, price: v.price,
    image: p.value!.images[0]?.url ?? null, slug: p.value!.slug
  }, qty.value)
  added.value = status === 'full' ? 'Your bag is full (30 items). Remove something first.' : `${qty.value} × ${p.value!.name} (${[v.size_label, v.color_name].filter(Boolean).join(', ')}) added to your bag.`
  if (status === 'full') return false
  const t = useTrack()
  t.ecommerce('add_to_cart', { items: [t.item(p.value!, { price: Number(v.price), quantity: qty.value, item_variant: [v.color_name, v.size_label].filter(Boolean).join(' / ') || undefined })] })
  return true
}
// CAT-29: same as the Buy dialog's Checkout Now (v1.11 D2): add to bag, then open /checkout with the whole bag.
async function checkoutNow() {
  if (!addToBag()) return
  added.value = ''
  busy.value = true
  await navigateTo('/checkout')
  busy.value = false
}
// GA4 view_item once the full product is known (it may arrive after mount on client navigation)
let viewed = false
function trackView() { if (viewed || !full.value) return; viewed = true; const t = useTrack(); t.ecommerce('view_item', { items: [t.item(full.value)] }) }
onMounted(trackView)
watch(full, trackView)

// CAT-30: each section opens and closes on its own header only (no accordion), so the page never jumps.
const openSecs = ref(new Set<string>(['description']))
function toggleSec(id: string) {
  const next = new Set(openSecs.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  openSecs.value = next
}
const sections = computed(() => [
  { id: 'description', label: 'Details', body: p.value?.description || p.value?.short_desc || '' },
  { id: 'care', label: 'Fabric & care', body: p.value?.care_notes ?? '' },
  { id: 'delivery', label: 'Delivery & payment', body: '' }
].filter((t) => t.id === 'delivery' || t.body))

// CAT-29: contact right under the actions (Settings → WhatsApp number / first support phone)
const wa = computed(() => waLink(s.value?.whatsapp_number))
const phone = computed(() => s.value?.support_phones?.[0] || s.value?.whatsapp_number || '')
const tel = computed(() => telLink(phone.value))
const waHref = computed(() => (wa.value ? `${wa.value}?text=${encodeURIComponent(`Hi, I'm interested in "${p.value?.name}" (${origin}/product/${slug})`)}` : ''))

// REV-03: stars under the title. The Reviews tab refreshes them after it loads.
const rating = ref(p.value?.rating ?? 0)
const reviewCount = ref(p.value?.review_count ?? 0)
watch(full, (f) => { if (f) { rating.value = f.rating ?? rating.value; reviewCount.value = f.review_count ?? reviewCount.value } })
// CAT-32: bottom tabs. Reviews first, Order policy second (static page "order-policy", edited in Website content).
const tab = ref<'reviews' | 'policy'>('reviews')
const { data: policy } = useLazyAsyncData('page-order-policy', () => api<StaticPage>('/pages/order-policy/').catch(() => null), { server: false })
const tabsEl = ref<HTMLElement | null>(null)
function toReviews() { tab.value = 'reviews'; tabsEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
function tabKey(e: KeyboardEvent) {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    tab.value = tab.value === 'reviews' ? 'policy' : 'reviews'
    nextTick(() => document.getElementById(`tab-${tab.value}`)?.focus())
  }
}
</script>

<template>
  <div v-if="p">
    <nav class="flex flex-wrap items-center text-[13px] text-muted" aria-label="Breadcrumb">
      <NuxtLink to="/" class="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-ink">Home</NuxtLink>
      <template v-for="(b, i) in p.breadcrumb" :key="b.slug"><span class="px-0.5">/</span><NuxtLink v-if="i === 0" :to="`/shop/${b.slug}`" class="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-ink">{{ b.name }}</NuxtLink><NuxtLink v-else :to="`/shop/${p.breadcrumb[0].slug}?sub=${b.slug}`" class="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-ink">{{ b.name }}</NuxtLink></template>
      <span class="px-0.5">/</span><span class="text-ink">{{ p.name }}</span>
    </nav>

    <section class="mt-5 grid gap-8 md:mt-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
      <!-- Gallery: thumb rail + large image (swipe, arrows, counter) -->
      <div class="flex min-w-0 flex-col-reverse gap-3 md:flex-row md:gap-4 lg:sticky lg:top-28 lg:self-start">
        <div ref="thumbs" class="no-scrollbar flex gap-2.5 overflow-x-auto md:max-h-[640px] md:flex-none md:flex-col md:overflow-y-auto md:overflow-x-visible" role="group" aria-label="Product photos">
          <button v-for="(im, i) in gallery" :key="im.url" type="button" class="w-16 flex-none overflow-hidden rounded-[6px] border bg-transparent p-0 transition-[border-color,opacity] md:w-[84px]" :class="i === active ? 'border-ink' : 'border-border opacity-70 hover:border-field hover:opacity-100'" :aria-label="`Photo ${i + 1}`" :aria-pressed="i === active" @click="active = i">
            <StoreTile :src="im.url" :alt="im.alt_text" :tile-key="p.id + i" :category="p.category.name" ratio="84/104" :width="84" :height="104" art-width="60%" />
          </button>
          <button v-if="!gallery.length" type="button" class="w-16 flex-none border border-ink md:w-[84px]" aria-label="Photo 1"><StoreTile :tile-key="p.id" :category="p.category.name" ratio="84/104" art-width="60%" /></button>
        </div>
        <!-- CAT-27 (v1.11): zoom buttons, pinch, Ctrl/⌘ + wheel, double-tap. CAT-31 (v1.12): swipe both ways at 1×. -->
        <StoreProductZoom v-if="gallery[active]" :src="gallery[active]?.url" :alt="gallery[active]?.alt_text || p.name" :tile-key="p.id + active" :category="p.category.name" :swipe="gallery.length > 1" :placeholder="cardPhoto && gallery[active]?.url === cardPhoto.url ? cardPhoto.src : undefined" class="min-w-0 flex-1 overflow-hidden rounded-[10px] md:rounded-[12px]" @swipe="step">
          <span v-if="p.tag" class="pointer-events-none absolute right-4 top-4 bg-bg px-2.5 py-1.5 text-xs font-medium uppercase tracking-[0.16em] md:right-7 md:top-7">{{ p.tag }}</span>
          <template v-if="gallery.length > 1">
            <button data-zoom-ui type="button" class="gal-arrow left-3 md:left-4" aria-label="Previous photo" @click="step(-1)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
            <button data-zoom-ui type="button" class="gal-arrow right-3 md:right-4" aria-label="Next photo" @click="step(1)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
            <!-- Many photos: a compact "3 / 13" counter instead of a dot row that would run into the zoom control on phones -->
            <span v-if="gallery.length > 7" class="pointer-events-none absolute bottom-4 left-4 rounded-full bg-bg/85 px-2.5 py-1 text-xs font-medium tabular-nums text-ink shadow-pop backdrop-blur-sm md:bottom-6 md:left-6" aria-hidden="true">{{ active + 1 }} / {{ gallery.length }}</span>
            <div v-else class="pointer-events-none absolute bottom-4 left-4 flex items-center gap-1.5 md:bottom-6 md:left-6" aria-hidden="true">
              <span v-for="(im, i) in gallery" :key="im.url" class="h-1.5 rounded-full bg-bg shadow-[0_0_0_0.5px_color-mix(in_srgb,var(--color-ink)_15%,transparent)] transition-all duration-300" :class="i === active ? 'w-5 opacity-100' : 'w-1.5 opacity-60'" />
            </div>
            <span class="sr-only" aria-live="polite">Photo {{ active + 1 }} of {{ gallery.length }}</span>
          </template>
        </StoreProductZoom>
        <StoreTile v-else :tile-key="p.id" :alt="p.name" :category="p.category.name" ratio="4/5" class="min-w-0 flex-1" art-width="52%">
          <div class="pointer-events-none absolute inset-5 border border-gold/30 md:inset-7" />
          <span v-if="p.tag" class="absolute right-4 top-4 bg-bg px-2.5 py-1.5 text-xs font-medium uppercase tracking-[0.16em] md:right-7 md:top-7">{{ p.tag }}</span>
        </StoreTile>
      </div>

      <!-- Info -->
      <div class="flex min-w-0 flex-col gap-6 lg:max-w-[560px] lg:gap-[26px]">
        <div class="flex flex-col gap-3">
          <div class="eyebrow">{{ p.category.name }}<template v-if="p.collection"> · {{ p.collection }}</template></div>
          <h1 class="font-display text-h1 leading-[1.05] md:text-h1-lg">{{ p.name }}</h1>
          <!-- REV-03: rating summary, jumps to the Reviews tab -->
          <button type="button" class="-my-1 inline-flex min-h-9 items-center gap-2 self-start text-[13px] text-body transition-colors hover:text-ink" data-track="pdp_reviews_jump" @click="toReviews">
            <StoreStars :value="rating" :size="15" label="Average rating" />
            <span v-if="reviewCount" class="underline decoration-border underline-offset-4">{{ rating.toFixed(1) }} · {{ reviewCount }} review{{ reviewCount === 1 ? '' : 's' }}</span>
            <span v-else class="underline decoration-border underline-offset-4">No reviews yet · write the first</span>
          </button>
          <div class="flex flex-wrap items-baseline gap-x-3.5 gap-y-1 text-2xl">
            <span class="font-medium">{{ taka(price) }}</span>
            <template v-if="p.discount_pct"><s class="text-base text-muted">{{ taka(p.compare_at_price) }}</s><span class="bg-accent px-2 py-0.5 text-sm font-semibold text-primary-contrast">−{{ p.discount_pct }}%</span></template>
            <span v-if="chosen" class="text-[13px] tracking-[0.06em] text-muted">SKU {{ chosen.sku }}</span>
          </div>
          <p v-if="p.short_desc" class="text-base leading-[1.7] text-body">{{ p.short_desc }}</p>
          <div v-else-if="loadingFull" class="flex flex-col gap-2 pt-1" aria-hidden="true"><span class="sk h-3.5 w-full" /><span class="sk h-3.5 w-4/5" /></div>
        </div>
        <div v-if="p.sold_out" class="border border-border bg-cream p-3 text-center text-sm uppercase tracking-[0.16em]">Sold out</div>

        <div v-if="colours.length" role="group" aria-label="Colour" class="flex flex-col gap-3 border-t border-border pt-[22px]">
          <div class="text-xs font-semibold uppercase tracking-[0.18em]">Colour <span class="ml-2 text-[15px] font-normal normal-case tracking-[0.04em] text-body">{{ colour }}</span></div>
          <div class="flex flex-wrap gap-2.5">
            <button v-for="c in colours" :key="c.name" type="button" :title="c.name" :aria-label="c.name" :aria-pressed="colour === c.name" class="flex h-12 w-12 items-center justify-center" @click="pickColour(c.name)">
              <!-- CAT-28: dark swatches get a faint light inner ring, light ones a darker outline, so both read on any theme -->
              <span class="h-[30px] w-[30px] rounded-full transition-shadow" :class="[colour === c.name ? 'ring-[1.5px] ring-ink ring-offset-[3px] ring-offset-bg' : 'ring-1 ring-ink/25', isDark(c.hex) ? 'shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-bg)_28%,transparent)]' : '', isLight(c.hex) ? 'shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-ink)_14%,transparent)]' : '']" :style="{ backgroundColor: c.hex }" />
            </button>
          </div>
        </div>
        <div v-if="sizes.some((v) => v.size_label)" role="group" aria-label="Size" class="flex flex-col gap-3">
          <div class="flex items-baseline justify-between"><div class="text-xs font-semibold uppercase tracking-[0.18em]">Size</div><button type="button" class="inline-flex min-h-11 items-center text-[13px] underline underline-offset-4" aria-haspopup="dialog" data-track="size_chart_open" @click="sizeFinder.show()">Size chart &amp; calculator</button></div>
          <div class="flex flex-wrap gap-2">
            <button v-for="v in sizes" :key="v.id" type="button" :disabled="!v.in_stock" class="chip-size" :aria-pressed="size === v.size_label" @click="size = v.size_label; needSize = false">{{ v.size_label }}</button>
          </div>
        </div>
        <p v-if="availability" class="-mt-2 text-sm" role="status" :class="chosen && !chosen.in_stock ? 'text-accent' : 'text-body'">{{ availability }}</p>

        <!-- Phones: quantity + wishlist sit in the flow (the pinned bar keeps only the two actions) -->
        <div v-if="!p.sold_out" class="flex items-center justify-between gap-3 md:hidden">
          <div class="flex h-11 items-center border border-field bg-surface" role="group" aria-label="Quantity">
            <button type="button" class="flex h-full w-11 items-center justify-center disabled:text-muted" :disabled="qty <= 1" aria-label="Decrease quantity" @click="qty = Math.max(1, qty - 1)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 12h14" /></svg></button>
            <span class="w-8 text-center tabular-nums" aria-live="polite">{{ qty }}</span>
            <button type="button" class="flex h-full w-11 items-center justify-center disabled:text-muted" :disabled="qty >= 10" aria-label="Increase quantity" @click="qty = Math.min(10, qty + 1)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
          </div>
          <StoreWishHeart :product-id="p.id" :slug="p.slug" :label="p.name" :price="p.price" class="!h-11 !w-11 border border-field bg-surface" />
        </div>
        <!-- CAT-29: quantity + wishlist, then Add to Bag / Checkout Now (icons as in the Buy dialog). Phones: pinned above the bottom nav. -->
        <div v-if="!p.sold_out" class="flex flex-col gap-2.5 max-md:sticky max-md:bottom-[60px] max-md:z-10 max-md:-mx-5 max-md:border-t max-md:border-border max-md:bg-bg/95 max-md:px-5 max-md:py-3 max-md:backdrop-blur">
          <div class="flex items-stretch gap-2.5 max-md:hidden">
            <div class="flex h-[52px] items-center border border-field bg-surface" role="group" aria-label="Quantity">
              <button type="button" class="flex h-full w-12 items-center justify-center disabled:text-muted" :disabled="qty <= 1" aria-label="Decrease quantity" @click="qty = Math.max(1, qty - 1)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 12h14" /></svg></button>
              <span class="w-9 text-center text-base tabular-nums" aria-live="polite">{{ qty }}</span>
              <button type="button" class="flex h-full w-12 items-center justify-center disabled:text-muted" :disabled="qty >= 10" aria-label="Increase quantity" @click="qty = Math.min(10, qty + 1)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
            </div>
            <div class="flex-1" />
            <StoreWishHeart :product-id="p.id" :slug="p.slug" :label="p.name" :price="p.price" class="!h-[52px] !w-[52px] border border-field bg-surface" />
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <button type="button" class="btn-o pdp-cta" :disabled="(!!chosen && !chosen.in_stock) || busy" data-track="add_to_bag" @click="addToBag">
              <!-- bag with a plus: "add to bag" -->
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.2 12.2a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /><path d="M12 11.5v6M9 14.5h6" /></svg>
              <span>Add to Bag</span>
            </button>
            <button type="button" class="btn pdp-cta" :disabled="(!!chosen && !chosen.in_stock) || busy" data-track="pdp_checkout_now" @click="checkoutNow">
              <!-- cart with an arrow: "go to checkout" -->
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2.5 4h2.3l2.4 11.3a1.5 1.5 0 0 0 1.5 1.2h8.7a1.5 1.5 0 0 0 1.5-1.1L21 7.5H5.6" stroke-linejoin="round" /><path d="M9.5 11.5h6.5M13.8 9.2l2.2 2.3-2.2 2.3" stroke-linecap="round" stroke-linejoin="round" /><circle cx="9.5" cy="20" r="1.3" /><circle cx="17.5" cy="20" r="1.3" /></svg>
              <span>Checkout Now</span>
            </button>
          </div>
        </div>
        <p v-if="needSize" class="err -mt-2" role="alert">Choose a size first.</p>
        <div v-if="added" class="fade-in flex items-center justify-between gap-3 border-l-[3px] border-gold bg-cream px-[18px] py-4 text-[15px]" role="status"><span>{{ added }}</span><NuxtLink to="/cart" class="whitespace-nowrap border-b border-ink text-xs font-medium uppercase tracking-[0.14em]">View bag</NuxtLink></div>

        <!-- CAT-29: delivery charges + order by phone / WhatsApp, right below the actions -->
        <div class="overflow-hidden rounded-[14px] border border-border bg-surface">
          <div class="grid grid-cols-2 divide-x divide-border">
            <div class="flex items-start gap-2.5 p-3 sm:gap-3 sm:p-4">
              <span class="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-cream text-gold"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V9l5-3v15M9 21V4l11 5v12M3 21h18M13 12h3M13 16h3" /></svg></span>
              <div class="min-w-0"><div class="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-muted sm:tracking-[0.14em]">Inside Dhaka</div><div class="mt-0.5 text-[17px] font-medium">{{ taka(s?.delivery_fee_inside_dhaka) }}</div><div v-if="s?.delivery_time_inside_dhaka" class="text-xs text-muted">{{ s.delivery_time_inside_dhaka }}</div></div>
            </div>
            <div class="flex items-start gap-2.5 p-3 sm:gap-3 sm:p-4">
              <span class="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-cream text-gold"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 6.5h12v9h-12zM13.5 9.5h4l3 3.2v2.8h-7zM5.5 18.5a1.8 1.8 0 1 0 0-.1zM17 18.5a1.8 1.8 0 1 0 0-.1z" /></svg></span>
              <div class="min-w-0"><div class="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-muted sm:tracking-[0.14em]">Outside Dhaka</div><div class="mt-0.5 text-[17px] font-medium">{{ taka(s?.delivery_fee_outside_dhaka) }}</div><div v-if="s?.delivery_time_outside_dhaka" class="text-xs text-muted">{{ s.delivery_time_outside_dhaka }}</div></div>
            </div>
          </div>
          <div v-if="wa || tel" class="flex flex-col gap-2.5 border-t border-border bg-cream/50 p-3 sm:flex-row">
            <a v-if="wa" :href="waHref" target="_blank" rel="noopener" class="pdp-contact text-[var(--brand-whatsapp)]" data-track="pdp_whatsapp">
              <svg class="h-5 w-5 flex-none" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path :d="SOCIAL_ICON_PATHS.whatsapp" /></svg>
              <span class="flex flex-col leading-tight"><span class="text-[11px] uppercase tracking-[0.12em] text-muted">Talk with WhatsApp</span><span class="text-[15px] font-medium text-ink">{{ s?.whatsapp_number }}</span></span>
            </a>
            <a v-if="tel" :href="tel" class="pdp-contact text-ink" data-track="pdp_call">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" class="flex-none" aria-hidden="true"><path d="M5 3.5h3.5l1.8 4.5-2.3 1.5a11 11 0 0 0 6.5 6.5l1.5-2.3 4.5 1.8V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 5.1 1.5 1.5 0 0 1 5 3.5z" /></svg>
              <span class="flex flex-col leading-tight"><span class="text-[11px] uppercase tracking-[0.12em] text-muted">Call to Phone</span><span class="text-[15px] font-medium">{{ phone }}</span></span>
            </a>
          </div>
        </div>

        <!-- CAT-30: sections stay open until their own header is clicked -->
        <!-- Same headers and heights as the real sections below, so nothing moves when the details arrive (v1.12 CLS) -->
        <div v-if="loadingFull" class="flex flex-col border-t border-border" aria-hidden="true">
          <div class="border-b border-border">
            <div class="flex min-h-14 items-center justify-between text-[12.5px] font-semibold uppercase tracking-[0.16em] text-muted">Details<span class="h-px w-3.5 bg-current" /></div>
            <div class="flex flex-col gap-[11px] pb-[22px] pt-1"><span class="sk h-3.5 w-full" /><span class="sk h-3.5 w-11/12" /><span class="sk h-3.5 w-4/5" /></div>
          </div>
          <div v-for="l in ['Fabric & care', 'Delivery & payment']" :key="l" class="flex min-h-14 items-center justify-between border-b border-border text-[12.5px] font-semibold uppercase tracking-[0.16em] text-muted">{{ l }}<span class="text-xl font-light">+</span></div>
        </div>
        <div v-else class="flex flex-col border-t border-border">
          <div v-for="t in sections" :key="t.id" class="border-b border-border">
            <button :id="`sec-h-${t.id}`" type="button" class="flex min-h-14 w-full items-center justify-between text-left text-[12.5px] font-semibold uppercase tracking-[0.16em]" :aria-expanded="openSecs.has(t.id)" :aria-controls="`sec-${t.id}`" @click="toggleSec(t.id)">
              {{ t.label }}
              <span class="relative h-3.5 w-3.5" aria-hidden="true"><span class="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-current" /><span class="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-current transition-transform duration-300" :class="openSecs.has(t.id) ? 'scale-y-0' : ''" /></span>
            </button>
            <div :id="`sec-${t.id}`" role="region" :aria-labelledby="`sec-h-${t.id}`" class="grid transition-[grid-template-rows] duration-300 ease-out" :class="openSecs.has(t.id) ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'" :inert="!openSecs.has(t.id) || undefined">
              <div class="overflow-hidden">
                <div class="pb-[22px] text-[15px] leading-[1.7] text-body">
                  <template v-if="t.id === 'delivery'">
                    <p>Inside Dhaka: {{ taka(s?.delivery_fee_inside_dhaka) }} <span v-if="s?.delivery_time_inside_dhaka">· {{ s.delivery_time_inside_dhaka }}</span></p>
                    <p>Outside Dhaka: {{ taka(s?.delivery_fee_outside_dhaka) }} <span v-if="s?.delivery_time_outside_dhaka">· {{ s.delivery_time_outside_dhaka }}</span></p>
                    <p class="mt-2">Cash on delivery all over Bangladesh. bKash, Nagad and bank payments are also accepted at checkout.</p>
                  </template>
                  <p v-else class="whitespace-pre-line">{{ t.body }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- CAT-32: Reviews (first) and Order policy (second) -->
    <section ref="tabsEl" class="scroll-mt-28 pt-14 md:pt-20" aria-label="Reviews and order policy">
      <div class="flex gap-1 border-b border-border" role="tablist" aria-label="More about this product" @keydown="tabKey">
        <button id="tab-reviews" type="button" role="tab" class="pdp-tab" :aria-selected="tab === 'reviews'" aria-controls="panel-reviews" :tabindex="tab === 'reviews' ? 0 : -1" @click="tab = 'reviews'">
          Reviews <span class="ml-1.5 inline-flex min-w-6 items-center justify-center rounded-full bg-cream px-1.5 py-0.5 text-[11px] tabular-nums tracking-normal">{{ reviewCount }}</span>
        </button>
        <button id="tab-policy" type="button" role="tab" class="pdp-tab" :aria-selected="tab === 'policy'" aria-controls="panel-policy" :tabindex="tab === 'policy' ? 0 : -1" @click="tab = 'policy'">Order policy</button>
      </div>
      <div v-show="tab === 'reviews'" id="panel-reviews" role="tabpanel" aria-labelledby="tab-reviews" class="pt-8 md:pt-10">
        <StoreProductReviews :slug="p.slug" :product-name="p.name" @summary="(r, n) => { rating = r; reviewCount = n }" />
      </div>
      <div v-show="tab === 'policy'" id="panel-policy" role="tabpanel" aria-labelledby="tab-policy" class="pt-8 md:pt-10">
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div v-if="policy?.body" class="policy-body max-w-3xl text-[15px] leading-[1.75] text-body" v-html="policy.body" />
        <p v-else class="hint">Order policy will appear here.</p>
      </div>
    </section>

    <section v-if="loadingFull" class="pt-16 md:pt-24" aria-hidden="true">
      <span class="sk mb-8 block h-8 w-56" />
      <div class="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-6"><div v-for="n in 4" :key="n" class="flex flex-col gap-3"><span class="sk block aspect-[3/4] w-full" /><span class="sk h-3 w-1/3" /><span class="sk h-4 w-3/4" /></div></div>
    </section>
    <section v-else-if="p.related.length" class="pt-16 md:pt-24">
      <div class="mb-8 flex items-end justify-between md:mb-9"><div class="flex flex-col gap-3"><div class="eyebrow">Complete the set</div><h2 class="font-display text-h2 md:text-h2-lg">You may also love</h2></div><NuxtLink :to="`/shop/${p.category.slug}`" class="lnk">View all</NuxtLink></div>
      <div class="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-6"><StoreProductCard v-for="r in p.related" :key="r.id" :product="r" /></div>
    </section>
  </div>

  <!-- Opened from a link without card data: full-page skeleton until the product arrives -->
  <div v-else role="status" aria-label="Loading product">
    <span class="sk block h-4 w-60" />
    <section class="mt-5 grid gap-8 md:mt-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16" aria-hidden="true">
      <div class="flex flex-col-reverse gap-3 md:flex-row md:gap-4">
        <div class="flex gap-2.5 md:flex-col"><span v-for="n in 4" :key="n" class="sk block aspect-[84/104] w-16 md:w-[84px]" /></div>
        <div class="sk aspect-[4/5] flex-1 rounded-[12px]">
          <span class="absolute inset-0 z-[1] flex flex-col items-center justify-center gap-3 text-gold">
            <svg class="sk-spin" width="40" height="40" viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" stroke-width="2" opacity="0.18" /><circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="28 200" /></svg>
            <span class="text-[10.5px] font-medium uppercase tracking-[0.24em]">Loading</span>
          </span>
        </div>
      </div>
      <div class="flex flex-col gap-4">
        <span class="sk h-3 w-28" /><span class="sk h-10 w-4/5" /><span class="sk h-4 w-40" /><span class="sk h-7 w-32" />
        <span class="sk h-3.5 w-full" /><span class="sk h-3.5 w-3/4" />
        <div class="mt-4 flex gap-3"><span v-for="n in 4" :key="n" class="sk h-[30px] w-[30px] rounded-full" /></div>
        <div class="flex gap-2"><span v-for="n in 5" :key="n" class="sk h-11 w-[54px]" /></div>
        <div class="mt-2 grid grid-cols-2 gap-2.5"><span class="sk h-[52px]" /><span class="sk h-[52px]" /></div>
        <span class="sk h-28 rounded-[14px]" />
      </div>
    </section>
    <span class="sr-only">Loading product…</span>
  </div>
</template>

<style scoped>
.pdp-cta { display: flex; height: 52px; align-items: center; justify-content: center; gap: 0.5rem; white-space: nowrap; padding: 0 0.5rem; font-size: 11.5px; letter-spacing: 0.1em; }
@media (min-width: 640px) { .pdp-cta { font-size: 12px; letter-spacing: 0.14em; } }
.pdp-cta:active:not(:disabled) { transform: scale(0.98); }
.pdp-contact { display: flex; min-height: 52px; flex: 1 1 0%; align-items: center; gap: 0.75rem; border-radius: 10px; border: 1px solid var(--color-border); background: var(--color-bg); padding: 0 0.9rem; transition: border-color 0.2s, transform 0.2s; }
.pdp-contact:hover { border-color: var(--color-ink); }
.gal-arrow { position: absolute; top: 50%; display: flex; height: 2.75rem; width: 2.75rem; transform: translateY(-50%); align-items: center; justify-content: center; border-radius: 9999px; background: color-mix(in srgb, var(--color-bg) 85%, transparent); color: var(--color-ink); box-shadow: 0 4px 18px color-mix(in srgb, var(--color-ink) 10%, transparent); backdrop-filter: blur(4px); opacity: 0; transition: opacity 0.25s, background-color 0.2s; }
.zoom-box:hover .gal-arrow, .gal-arrow:focus-visible { opacity: 1; }
.gal-arrow:hover { background: var(--color-bg); }
@media (hover: none) { .gal-arrow { opacity: 0.9; height: 2.25rem; width: 2.25rem; } }
.pdp-tab { position: relative; display: inline-flex; min-height: 3.25rem; align-items: center; padding: 0 1.1rem; font-size: 12.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.16em; color: var(--color-muted); transition: color 0.2s; }
.pdp-tab:hover, .pdp-tab[aria-selected='true'] { color: var(--color-ink); }
.pdp-tab::after { content: ''; position: absolute; inset: auto 0.6rem -1px; height: 2px; background: var(--color-ink); transform: scaleX(0); transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1); }
.pdp-tab[aria-selected='true']::after { transform: scaleX(1); }
.policy-body :deep(h2), .policy-body :deep(h3) { margin: 1.4em 0 0.4em; font-family: var(--font-display, serif); font-size: 1.25rem; color: var(--color-ink); }
.policy-body :deep(h2:first-child), .policy-body :deep(h3:first-child) { margin-top: 0; }
.policy-body :deep(p) { margin: 0.4em 0; }
.policy-body :deep(ul) { margin: 0.4em 0; padding-left: 1.2em; list-style: disc; }
.no-scrollbar { scrollbar-width: none; }
/* Instant open (v1.12): skeleton blocks with a soft moving sheen while the product loads */
.sk { position: relative; display: block; overflow: hidden; border-radius: 6px; background: var(--color-cream); }
.sk::after { content: ''; position: absolute; inset: 0; background: linear-gradient(105deg, transparent 30%, color-mix(in srgb, var(--color-bg) 65%, transparent) 50%, transparent 70%); transform: translateX(-100%); animation: pdp-sheen 1.4s ease-in-out infinite; }
.sk-spin { position: relative; z-index: 1; animation: pdp-spin 0.9s linear infinite; }
@keyframes pdp-sheen { to { transform: translateX(100%); } }
@keyframes pdp-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .sk::after, .sk-spin { animation-duration: 3s; } }
.no-scrollbar::-webkit-scrollbar { display: none; }
</style>
