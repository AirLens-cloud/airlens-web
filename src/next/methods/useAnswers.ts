import { useEffect, useRef, useState, type RefObject } from 'react'
import { streamAssistantReply } from '../../api/assistant'
import { TURNSTILE_SITE_KEY } from '../../lib/config/dataSources'
import { mountTurnstileWidget, unmountTurnstileWidget } from '../../lib/turnstile'
import type { ChatCitation, ChatRefusal, ChatStreamEvent } from '../../types/chat'
import type { Lang } from '../lib/lang'

/** As long as the worker lets a message be, a former answer included. */
export const LONGEST = 2000
/** On December 25, 2026 the first words took 8 to 39 seconds, and the last 10 to 54. The
 *  check before the first question took up to 25 more. */
const PATIENCE_MS = 120_000
/** Where the worker speaks for itself, in both languages at once. */
const NOTICE = /(?:^|\n)\[AirLens\][\s\S]*$/

/** Why there is no answer. Two of the reasons come in place of one: today's share for
 *  everyone is used up, or the model wrote nothing. */
export type Refusal = ChatRefusal | 'used_up' | 'empty'

export interface Answer {
  id: number
  question: string
  /** The texts that the model was given to read. */
  texts: ChatCitation[]
  reply: string
  /** None while it is on its way. `cut`: the reply stops before its end. */
  end?: 'whole' | 'cut' | Refusal
}

export const isRefusal = (end: Answer['end']): end is Refusal =>
  end !== undefined && end !== 'whole' && end !== 'cut'

function endOf(done: Extract<ChatStreamEvent, { type: 'done' }>, reply: string): Answer['end'] {
  if (done.refused) return done.refused
  if (done.budget === 'exhausted') return 'used_up'
  const written = reply.replace(NOTICE, '')
  if (!written.trim()) return 'empty'
  return written === reply && done.finish_reason !== 'length' ? 'whole' : 'cut'
}

/**
 * What was asked on this page and what came of it, the newest first. `check` is where
 * Cloudflare can ask for a sign that the reader is a person.
 */
export function useAnswers(lang: Lang, check: RefObject<HTMLDivElement | null>) {
  const [answers, setAnswers] = useState<Answer[]>([])
  const [draft, setDraft] = useState('')
  const asked = useRef(0)
  const running = useRef<AbortController>(null)

  useEffect(
    () => () => {
      running.current?.abort()
      unmountTurnstileWidget()
    },
    [],
  )

  /** One at a time: a new question ends the answer before it, wherever that is. */
  async function ask(question: string): Promise<void> {
    running.current?.abort()
    const controller = new AbortController()
    running.current = controller
    const { signal } = controller
    const id = ++asked.current
    const former = answers
      .map((one) => (one.end || !one.reply ? one : { ...one, end: 'cut' as const }))
      .filter(({ end }) => end && !isRefusal(end))
    let reply = ''

    const change = (part: Partial<Answer>) => {
      if (signal.aborted) return
      setAnswers((all) => all.map((one) => (one.id === id ? { ...one, ...part } : one)))
    }
    const finish = (end: Answer['end']) => {
      if (signal.aborted) return
      change({ end })
      // Not to be typed again.
      if (isRefusal(end)) setDraft((now) => now || question)
      window.clearTimeout(limit)
      controller.abort()
    }
    const lost = () => finish(reply ? 'cut' : 'unreachable')

    setAnswers([{ id, question, texts: [], reply }, ...former])
    const limit = window.setTimeout(lost, PATIENCE_MS)
    try {
      // Only now, not before: opening the page sends nothing to anyone (src/content/legal.ts).
      // When it does not come, the worker says what it makes of that.
      await mountTurnstileWidget(check.current!, TURNSTILE_SITE_KEY).catch(() => {})
      if (signal.aborted) return
      const messages = [
        ...former.toReversed().flatMap((one) => [
          { role: 'user' as const, content: one.question },
          { role: 'assistant' as const, content: one.reply.slice(0, LONGEST) },
        ]),
        { role: 'user' as const, content: question },
      ]
      for await (const event of streamAssistantReply(messages, lang, '/methodology', signal)) {
        if (event.type === 'citations') change({ texts: event.citations })
        else if (event.type === 'token') {
          reply += event.content
          change({ reply: reply.replace(NOTICE, '') })
        } else return finish(endOf(event, reply))
      }
    } catch {
      // The connection broke.
    }
    lost()
  }

  return { answers, draft, setDraft, ask }
}
