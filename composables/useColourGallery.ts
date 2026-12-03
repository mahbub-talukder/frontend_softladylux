// SRS v1.12 CAT-31: the photo gallery and the colour selector stay in step, on the product page and in the Buy dialog.
// - Photos keep the owner's order (no re-sorting when a colour is picked, so swiping never jumps around).
// - Picking a colour shows that colour's first photo (when one is tagged with it).
// - Swiping / arrows / thumbnails onto a photo tagged with another colour select that colour; untagged photos
//   (detail shots, packaging) leave the colour as it is.
import type { Ref } from 'vue'

interface Photo { url: string; color?: string }
const same = (a = '', b = '') => a.trim().toLowerCase() === b.trim().toLowerCase()

export function useColourGallery(photos: Ref<Photo[]>, colour: Ref<string>, colourNames: Ref<string[]>, setColour: (c: string) => void) {
  const firstOf = (c: string) => photos.value.findIndex((p) => p.color && same(p.color, c))
  const active = ref(Math.max(0, firstOf(colour.value)))

  /** Colour picked by the shopper: move the gallery to that colour's photo unless one is already showing. */
  function pickColour(c: string) {
    setColour(c)
    const cur = photos.value[active.value]
    if (cur?.color && same(cur.color, c)) return
    const i = firstOf(c)
    if (i >= 0) active.value = i
  }
  /** Step through the photos (wraps around) — swipe, arrows, keys. */
  function step(dir: 1 | -1) {
    const n = photos.value.length
    if (n > 1) active.value = (active.value + dir + n) % n
  }
  // Photo → colour: a tagged photo of another (existing) colour selects it.
  watch(active, (i) => {
    const tag = photos.value[i]?.color
    if (!tag || same(tag, colour.value)) return
    const name = colourNames.value.find((n) => same(n, tag))
    if (name) setColour(name)
  })
  // Photos arrive later (the full product after the card's single photo): stay on the photo already on screen when it
  // is in the new list (no blink to another, not-yet-loaded photo; its colour tag then selects the colour), otherwise
  // open on the chosen colour's photo.
  watch(photos, (now, before) => {
    const shownUrl = before?.[active.value]?.url
    const keep = shownUrl ? now.findIndex((p) => p.url === shownUrl) : -1
    if (keep >= 0) {
      active.value = keep
      const tag = now[keep]?.color // same index → the active watcher won't fire, so sync the colour here
      const name = tag && !same(tag, colour.value) ? colourNames.value.find((n) => same(n, tag)) : undefined
      if (name) setColour(name)
      return
    }
    if (active.value >= photos.value.length) active.value = 0
    const cur = photos.value[active.value]
    if (colour.value && !(cur?.color && same(cur.color, colour.value))) { const i = firstOf(colour.value); if (i >= 0) active.value = i }
  })
  return { active, pickColour, step }
}
