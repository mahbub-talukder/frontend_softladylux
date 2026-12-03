// SRS CAT-28 (v1.12): a colour swatch is never painted empty. Rows saved with a colour name but no hex
// (the admin colour input *shows* black while its value is still empty) used to render transparent, so
// "Black" looked white. Order: the saved hex, else a well-known colour name, else a neutral tone
// (same on server and client, so no hydration mismatch). Dark swatches also get a light inner ring so they stay visible on dark themes.
import { NAMED_SWATCHES as KNOWN, NEUTRAL_SWATCH as NEUTRAL } from '~/utils/variantPresets'

const HEX = /^#[0-9a-f]{6}$/i

export function swatch(hex: string | null | undefined, name = ''): string {
  if (hex && HEX.test(hex)) return hex
  return KNOWN[name.trim().toLowerCase()] ?? NEUTRAL
}

/** True for very dark swatches (luma under ~18%): they need a light inner ring to read on dark backgrounds. */
export function isDark(hex: string): boolean {
  if (!HEX.test(hex)) return false
  const n = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 46
}

/** True for very light swatches (white, ivory): they need a darker outline on light backgrounds. */
export function isLight(hex: string): boolean {
  if (!HEX.test(hex)) return false
  const n = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 225
}
