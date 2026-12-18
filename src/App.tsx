import { lazy, Suspense, useEffect, useState } from 'react'
import { LangProvider } from './lib/i18n'
import { loadReporter } from './lib/screens'
import { Razai } from './screens/mock/Razai'

// The landing page ships alone; each app screen (and the map library the volunteer and control
// screens use) loads the first time it is opened.
const Reporter = lazy(() => loadReporter().then((m) => ({ default: m.Reporter })))
const Volunteer = lazy(() => import('./screens/Volunteer').then((m) => ({ default: m.Volunteer })))
const Control = lazy(() => import('./screens/Control').then((m) => ({ default: m.Control })))

/** Hash routes so static hosting (Amplify, S3) needs no rewrite rules. */
function useRoute() {
  const read = () => location.hash.replace(/^#/, '').split('?')[0] || '/'
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => setRoute(read())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

/**
 * The site opens on the landing page (/, also /about). Its "open the app" button leads to the
 * report screen (/report): that tap is what lets the browser play Sahayak's spoken greeting.
 */
export default function App() {
  const route = useRoute()
  return (
    <LangProvider>
      <Suspense fallback={<div className="route-wait" />}>
        {route.startsWith('/report') ? <Reporter /> : route.startsWith('/volunteer') ? <Volunteer /> : route.startsWith('/control') ? <Control /> : <Razai />}
      </Suspense>
    </LangProvider>
  )
}
