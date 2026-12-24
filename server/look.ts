import { PERSON_ANSWER, type Ai } from './ai.ts'
import { hasPerson, topLabels } from './labels.ts'
import type { Store } from './store.ts'
import type { LookEvent, ServerCount } from './types.ts'

/** Sends one photo through safety, then labels, then Claude, and reports each step as it happens. */
export async function* look(photo: Uint8Array, ai: Ai, store: Store): AsyncGenerator<LookEvent> {
  // A failed counter should never spoil a kid's answer.
  const count = (kind: ServerCount) => store.addCount(kind).catch(() => {})
  try {
    yield { type: 'step', step: 'safety' }
    if (await ai.isFlagged(photo)) {
      yield { type: 'stop', reason: 'flagged' }
      await count('flagged')
      return
    }

    yield { type: 'step', step: 'objects' }
    const found = await ai.findLabels(photo)
    if (hasPerson(found)) {
      // Photos of people never go on to the second AI. A lone hand holding something may.
      yield { type: 'answer', answer: PERSON_ANSWER }
      await count('person')
      return
    }
    const labels = topLabels(found)
    yield { type: 'labels', labels }

    yield { type: 'step', step: 'claude' }
    const answer = await ai.describe(photo, labels)
    if (!answer) {
      yield { type: 'stop', reason: 'flagged' }
      await count('flagged')
      return
    }
    yield { type: 'answer', answer }
    if (answer.kind !== 'guess') await count(answer.kind)
  } catch (error) {
    // Only the kind of failure is logged, never the photo, the labels or the answer.
    console.error('look failed', error instanceof Error ? error.name : 'unknown')
    yield { type: 'stop', reason: 'error' }
    await count('error')
  }
}
