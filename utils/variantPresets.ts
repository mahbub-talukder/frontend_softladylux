// Quick-pick chips for the product form (AdminProducts board). Sizes follow the size charts;
// colour swatches are only a starting point: double-click a colour chip to change its swatch.
export const SIZE_PRESETS = ['32B', '34B', '34C', '36B', '36C', '38C', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size']
export const COLOUR_PRESETS: { name: string; hex: string }[] = [
  { name: 'Black', hex: '#000000' }, { name: 'Red', hex: '#E53935' }, { name: 'Green', hex: '#43A047' },
  { name: 'Pink', hex: '#EC407A' }, { name: 'Gray', hex: '#9E9E9E' }, { name: 'Yellow', hex: '#FDD835' },
  { name: 'Magenta', hex: '#D500F9' }
]
export const DEFAULT_SWATCH = '#B9AD9C'
// CAT-28 (v1.12): storefront fallback for a colour saved without a hex (see utils/colour.ts). Product data, not UI.
export const NEUTRAL_SWATCH = '#B9AD9C'
export const NAMED_SWATCHES: Record<string, string> = {
  black: '#1A1A1A', white: '#FFFFFF', ivory: '#EFE8DB', nude: '#D9B8A4', skin: '#E8C4A8', sand: '#CDB99A',
  rose: '#C98A9A', pink: '#EC407A', red: '#E53935', maroon: '#7B1E2B', navy: '#1F2A44', blue: '#1E88E5',
  green: '#43A047', yellow: '#FDD835', gray: '#9E9E9E', grey: '#9E9E9E', brown: '#6D4C41', purple: '#7E57C2',
  magenta: '#D500F9', olive: '#6B7A3A', beige: '#D8C3A5', cream: '#F3E9D2', orange: '#FB8C00', rosewood: '#8C5550'
}
