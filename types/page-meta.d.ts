// v1.12: storefront pages that run edge to edge inside the shared layout (layouts/default.vue).
declare module '#app' {
  interface PageMeta { bleed?: boolean }
}
export {}
