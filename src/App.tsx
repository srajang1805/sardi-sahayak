import { useEffect, useState } from 'react'
import { LangProvider } from './lib/i18n'
import { Control } from './screens/Control'
import { Razai } from './screens/mock/Razai'
import { Reporter } from './screens/Reporter'
import { Volunteer } from './screens/Volunteer'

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
      {route.startsWith('/report') ? <Reporter /> : route.startsWith('/volunteer') ? <Volunteer /> : route.startsWith('/control') ? <Control /> : <Razai />}
    </LangProvider>
  )
}
