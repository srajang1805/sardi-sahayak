import { getRequestListener } from '@hono/node-server'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** In development the API (server/app.ts) runs inside the Vite dev server, reloaded on edit. */
function api(): Plugin {
  return {
    name: 'sardi-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const { app } = (await server.ssrLoadModule('/server/app.ts')) as { app: { fetch: (r: Request) => Response | Promise<Response> } }
          await getRequestListener(app.fetch)(req, res)
        } catch (e) {
          next(e)
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), api()],
})
