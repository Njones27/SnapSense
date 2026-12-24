import { createServerAuth } from '@aws-amplifygen3/auth-js/server'

/** Resolves to the signed-in club member's email, or null. */
export type StaffCheck = (headers: Headers) => Promise<string | null>

export function amplifyStaff(backendUrl: string, publishableKey: string): StaffCheck {
  return async (headers) => {
    if (!headers.get('cookie')) return null
    const auth = createServerAuth({ baseUrl: `${backendUrl}/auth`, publishableKey, headers })
    const { data } = await auth.getUser()
    return data?.user?.email ?? null
  }
}
