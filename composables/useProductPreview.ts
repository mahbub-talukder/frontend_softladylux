// SRS v1.12 CAT-11 (instant product page): a product card hands what it already shows (photo, name, price, colours,
// sizes) to the product page, which paints it at once while the full product loads in the background.
import type { CardProduct, ProductDetail } from '~/types/api'

// Hover / touch prefetch (v1.12 speed): the full product request starts when the shopper is about to open it. Used
// once by the product page and only within 30 s, so stock and prices are never stale; checkout re-validates anyway.
const TTL = 30_000
const inflight = new Map<string, { p: Promise<ProductDetail>; t: number }>()

export function useProductPreview() {
  const { api } = useApi()
  const store = useState<Record<string, CardProduct>>('product-preview', () => ({}))
  // v1.12: the exact photo file the card displayed (already in the browser cache), shown at once on the product page
  const shown = useState<Record<string, { url: string; src: string }>>('product-preview-photo', () => ({}))
  /** Remember a card's data (and the photo file it displayed) just before navigating to its product page. */
  function remember(p: CardProduct, displayedSrc?: string) {
    store.value = { ...store.value, [p.slug]: p }
    if (displayedSrc && p.image) shown.value = { ...shown.value, [p.slug]: { url: p.image.url, src: displayedSrc } }
  }
  /** The card's already-downloaded photo for this product: `url` is the original (to match the gallery), `src` the file. */
  const cardPhoto = (slug: string) => shown.value[slug] ?? null
  /** A ProductDetail-shaped stand-in built from the card (no description, one photo, no related yet). */
  function preview(slug: string): ProductDetail | null {
    const c = store.value[slug]
    if (!c) return null
    const hex = (n: string) => c.colors.find((x) => x.name === n)?.hex ?? ''
    return {
      ...c, short_desc: '', description: '', care_notes: '', collection: '', uom: '', seo_title: '', seo_description: '',
      images: c.image ? [c.image] : [],
      variants: c.variants.map((v) => ({ id: v.id, sku: v.sku ?? '', size_label: v.size_label, color_name: v.color_name, color_hex: hex(v.color_name), price: v.price ?? c.price, in_stock: v.in_stock, low_stock_left: null })),
      breadcrumb: [c.category, ...(c.subcategory ? [c.subcategory] : [])],
      related: []
    }
  }
  function prefetch(slug: string) {
    if (import.meta.server) return
    const e = inflight.get(slug)
    if (e && Date.now() - e.t < TTL) return
    const p = api<ProductDetail>(`/products/${slug}/`)
    p.catch(() => inflight.delete(slug))
    inflight.set(slug, { p, t: Date.now() })
  }
  /** The prefetched request for this product, if fresh (consumed once). */
  function take(slug: string): Promise<ProductDetail> | null {
    const e = inflight.get(slug)
    inflight.delete(slug)
    return e && Date.now() - e.t < TTL ? e.p : null
  }
  return { remember, preview, prefetch, take, cardPhoto }
}
