import type { Label as RekognitionLabel, ModerationLabel } from '@aws-sdk/client-rekognition'
import type { Label } from './types.ts'

export const MIN_CONFIDENCE = 60

/** Labels that mean a whole person or a face is in the photo. */
const PEOPLE = new Set([
  'person', 'human', 'people', 'face', 'head', 'man', 'woman', 'boy', 'girl', 'male', 'female',
  'adult', 'teen', 'child', 'kid', 'baby', 'newborn', 'toddler', 'selfie', 'portrait', 'crowd',
])

/** A hand holding a toy is fine, so these alone don't count as a person. */
const HANDS = new Set(['hand', 'finger', 'thumb', 'nail', 'wrist', 'palm', 'arm', 'body part'])

const key = (name?: string) => (name ?? '').toLowerCase()

/** The detector adds these to any photo with a hand in it, so next to a hand they prove nothing. */
const ANYONE = new Set(['person', 'human', 'people'])

/** True when anything in the photo points to a person, unless a hand is the only sign of one. */
export function hasPerson(found: RekognitionLabel[]): boolean {
  const others = found.filter((label) => !HANDS.has(key(label.Name)))
  const moreThanAHand = others.some((label) =>
    (PEOPLE.has(key(label.Name)) && !ANYONE.has(key(label.Name)))
    || (label.Parents ?? []).some((p) => PEOPLE.has(key(p.Name)) || key(p.Name) === 'body part')
    || (label.Categories ?? []).some((c) => key(c.Name) === 'person description' && !ANYONE.has(key(label.Name))))
  const hand = others.length < found.length
  return moreThanAHand || (!hand && others.some((label) => ANYONE.has(key(label.Name))))
}

/** Red or wet things such as an apple get mistaken for blood, so that check has to be surer than the rest. */
const BLOOD = new Set(['violence', 'graphic violence', 'blood & gore'])
export const MIN_UNSAFE = 50
const MIN_BLOOD = 90

export function isUnsafe(found: ModerationLabel[]): boolean {
  return found.some((label) => (label.Confidence ?? 100) >= (BLOOD.has(key(label.Name)) ? MIN_BLOOD : MIN_UNSAFE))
}

/**
 * Up to three guesses, most specific first. The detector returns "Toy" and "Plush" along with
 * "Teddy Bear", so labels that are only the wider group of another label go last.
 */
export function topLabels(found: RekognitionLabel[], limit = 3): Label[] {
  const usable = found.filter((label) => {
    if (!label.Name || (label.Confidence ?? 0) < MIN_CONFIDENCE) return false
    if (HANDS.has(key(label.Name)) || PEOPLE.has(key(label.Name))) return false
    return !(label.Categories ?? []).some((c) => key(c.Name) === 'person description')
  })
  const wider = new Set(usable.flatMap((label) => (label.Parents ?? []).map((p) => key(p.Name))))
  const rank = (label: RekognitionLabel) => (wider.has(key(label.Name)) ? 1 : 0)
  return usable
    .sort((a, b) => rank(a) - rank(b) || (b.Confidence ?? 0) - (a.Confidence ?? 0))
    .slice(0, limit)
    .map((label) => ({
      name: label.Name!,
      confidence: Math.round(label.Confidence ?? 0),
      boxes: (label.Instances ?? []).slice(0, 5).flatMap(({ BoundingBox: b }) =>
        b ? [{ left: b.Left ?? 0, top: b.Top ?? 0, width: b.Width ?? 0, height: b.Height ?? 0 }] : [],
      ),
    }))
}
