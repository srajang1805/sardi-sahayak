/** Loaders for the app screens, shared by the router and the landing page's prefetch. */
export const loadReporter = () => import('../screens/Reporter')

/** The landing page's main button leads to the report screen: fetch it once the page is idle. */
export function prefetchReporter() {
  const go = () => void loadReporter()
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 4000 })
  else setTimeout(go, 2500)
}
