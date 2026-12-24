import { awsAi, practiceAi } from './ai.ts'
import type { Parts } from './app.ts'
import { amplifyStaff } from './staff.ts'
import { amplifyStore, memoryStore } from './store.ts'

export function chooseParts(): Parts {
  const url = process.env.AMPLIFY_BACKEND_URL
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY

  // The build replaces NODE_ENV with "production", so practice mode is never in a deployed app.
  if (process.env.NODE_ENV !== 'production') {
    const ai = process.env.SNAPSENSE_REAL_AI === '1' ? awsAi() : practiceAi()
    const practice = process.env.SNAPSENSE_REAL_AI !== '1'
    if (!url || !key) return { ai, practice, store: memoryStore(), staff: async () => 'practice@localhost' }
    return { ai, practice, store: amplifyStore(url), staff: amplifyStaff(url, key) }
  }

  if (!url || !key) throw new Error('The Amplify backend is missing, so AMPLIFY_BACKEND_URL is not set.')
  return { ai: awsAi(), store: amplifyStore(url), staff: amplifyStaff(url, key) }
}
