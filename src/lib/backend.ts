import { createClient } from '@aws-amplifygen3/backend-client-js'

let client: ReturnType<typeof createClient<any>> | undefined

/** Used only on the sign-in page. The session goes in a cookie so our own server can check it. */
export function auth() {
  client ??= createClient<any>(
    import.meta.env.AMPLIFY_BACKEND_URL,
    import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
    { auth: { sessionStore: 'cookie' } },
  )
  return client.auth
}
