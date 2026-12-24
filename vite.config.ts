import { getRequestListener } from '@hono/node-server'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Runs the server route inside the dev server, so `npm run dev` is the whole app. */
function api(): Plugin {
  return {
    name: 'snapsense-api',
    async configureServer(server) {
      const { createApp } = await server.ssrLoadModule('/server/app.ts')
      const { chooseParts } = await server.ssrLoadModule('/server/parts.ts')
      const listener = getRequestListener(createApp(chooseParts()).fetch)
      server.middlewares.use((req, res, next) => (req.url?.startsWith('/api/') ? void listener(req, res) : next()))
    },
  }
}

// Both values are made to be public. Amplify sets them for each build.
const publicValue = (name: string) => JSON.stringify(process.env[name] ?? '')

export default defineConfig({
  plugins: [react(), !process.env.VITEST && api()],
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': publicValue('AMPLIFY_BACKEND_URL'),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': publicValue('AMPLIFY_BACKEND_PUBLISHABLE_KEY'),
  },
})
