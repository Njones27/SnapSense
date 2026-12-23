import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { chooseParts } from './parts.ts'

serve({
  fetch: createApp(chooseParts()).fetch,
  hostname: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.PORT ?? 3000),
})
