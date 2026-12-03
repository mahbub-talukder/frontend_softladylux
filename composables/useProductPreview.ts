// SRS v1.12 CAT-11 (instant product page): a product card hands what it already shows (photo, name, price, colours,
// sizes) to the product page, which paints it at once while the full product loads in the background.
import type { CardProduct, ProductDetail } from '~/types/api'

export function useProductPreview() {
  const store = useState<Record<string, CardProduct>>('product-preview', () => ({}))
  /** Remember a card's data just before navigating to its product page. */
  function remember(p: CardProduct) { store.value = { ...store.value, [p.slug]: p } }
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
  return { remember, preview }
}
