/**
 * Slows down one address that sends far more than a room of kids would. A whole venue can share
 * one address on guest Wi-Fi, so the limit is high. The daily photo limit in the database is what
 * caps the bill. Addresses stay in this process's memory for a minute and are never stored.
 */
export function rateLimiter(perMinute: number, now: () => number = Date.now) {
  let windowStart = now()
  let seen = new Map<string, number>()
  return (address: string): boolean => {
    if (now() - windowStart >= 60_000) {
      windowStart = now()
      seen = new Map()
    }
    const count = (seen.get(address) ?? 0) + 1
    seen.set(address, count)
    return count <= perMinute
  }
}

/** Amplify adds the visitor's address fourth from the end. Anything earlier is typed by the caller. */
export function clientAddress(forwardedFor: string | undefined): string {
  const parts = (forwardedFor ?? '').split(',').map((p) => p.trim()).filter(Boolean)
  return parts.at(-4) ?? 'unknown'
}
