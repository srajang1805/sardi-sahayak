import { useEffect, useState } from 'react'
import { LangProvider } from './lib/i18n'
import { Control } from './screens/Control'
import { Landing } from './screens/Landing'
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

export default function App() {
  const route = useRoute()
  return (
    <LangProvider>
      {route.startsWith('/about') ? <Landing /> : route.startsWith('/volunteer') ? <Volunteer /> : route.startsWith('/control') ? <Control /> : <Reporter />}
    </LangProvider>
  )
}
