import { serve } from '@hono/node-server'
import { app } from './app'

// Amplify's Node.js adapter routes /api here; it sets HOST and PORT.
const port = Number(process.env.PORT ?? 8787)
serve({ fetch: app.fetch, hostname: process.env.HOST ?? '127.0.0.1', port }, (info) => {
  console.log(`Sardi Sahayak API on ${info.address}:${info.port}`)
})
