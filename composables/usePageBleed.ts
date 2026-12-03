// v1.12: whether the page on screen runs edge to edge (definePageMeta({ bleed: true })). Set from the route on first
// render and switched by app.vue at the moment a new page enters, not when the URL changes.
export const usePageBleed = () => useState('page-bleed', () => !!useRoute().meta.bleed)
