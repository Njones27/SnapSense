// Shared by the server and the pages.

export interface Box { left: number; top: number; width: number; height: number }

/** One thing the detector found. Confidence is 0 to 100. */
export interface Label { name: string; confidence: number; boxes: Box[] }

export type Step = 'safety' | 'objects' | 'claude'

export interface Answer {
  /** guess: Claude named the object. question: nothing was found, so Claude asks. person: a person is in the photo. */
  kind: 'guess' | 'question' | 'person'
  name: string
  text: string
}

export type StopReason = 'flagged' | 'closed' | 'limit' | 'busy' | 'bad_photo' | 'error'

/** The look route answers with one of these per line, as each step happens. */
export type LookEvent =
  | { type: 'step'; step: Step }
  | { type: 'labels'; labels: Label[] }
  | { type: 'answer'; answer: Answer; practice?: true }
  | { type: 'stop'; reason: StopReason }

/** Totals a visitor's page may add to. */
export const VISITOR_COUNTS = ['got_it', 'stumped', 'quiz_right', 'quiz_wrong', 'under_5s', 'over_5s'] as const
export type VisitorCount = (typeof VISITOR_COUNTS)[number]

/** Totals only the server adds to. */
export type ServerCount = 'flagged' | 'person' | 'question' | 'error'

export interface Settings { is_open: boolean; event_name: string; daily_photo_limit: number }
export interface CounterRow { event_name: string; day: string; kind: string; total: number }
