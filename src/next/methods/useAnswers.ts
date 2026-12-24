import { useEffect, useRef, useState, type RefObject } from 'react'
import { streamAssistantReply } from '../../api/assistant'
import { TURNSTILE_SITE_KEY } from '../../lib/config/dataSources'
import {
  getTurnstileToken,
  mountTurnstileWidget,
  unmountTurnstileWidget,
} from '../../lib/turnstile'
import type { ChatCitation, ChatRefusal, ChatStreamEvent } from '../../types/chat'
import type { Lang } from '../lib/lang'

/** As long as the worker lets a message be, a former answer included. */
export const LONGEST = 2000
/** So many of the last answers go along with a question: it may be about them. */
const RECENT = 4
/** On December 25, 2026 the first words took 8 to 39 seconds, and the last 10 to 54. The
 *  check before the first question took up to 25 more. */
const PATIENCE_MS = 120_000
/** Where the worker speaks for itself, in both languages at once. */
const NOTICE = /\[AirLens\] [\s\S]*$/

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
  /** When that was. */
  ended?: number
}

export const isRefusal = (end: Answer['end']): end is Refusal =>
  end !== undefined && end !== 'whole' && end !== 'cut'

function endOf(done: Extract<ChatStreamEvent, { type: 'done' }>, reply: string): Answer['end'] {
  if (done.refused) return done.refused
  if (done.budget === 'exhausted') return 'used_up'
  if (!reply) return 'empty'
  // Else the model came to its limit or broke off, or the worker stopped it.
  return done.finish_reason === 'stop' ? 'whole' : 'cut'
}

/**
 * What was asked on this page and what came of it, the newest first. `check` is where
 * Cloudflare can ask for a sign that the reader is a person. `box` says that it does, or
 * that it did: then there is nothing left to check, although the box still stands there.
 */
export function useAnswers(lang: Lang, check: RefObject<HTMLDivElement | null>) {
  const [answers, setAnswers] = useState<Answer[]>([])
  const [draft, setDraft] = useState('')
  const [box, setBox] = useState<'open' | 'over'>()
  const asked = useRef(0)
  /** The question whose answer is the first that may go along with another. */
  const first = useRef(0)
  const running = useRef<AbortController>(null)

  useEffect(
    () => () => {
      running.current?.abort()
      unmountTurnstileWidget()
    },
    [],
  )

  /** Only when a question needs it: opening the page sends nothing to anyone
   *  (src/content/legal.ts). */
  async function getToken(): Promise<string | null> {
    try {
      await mountTurnstileWidget(check.current!, TURNSTILE_SITE_KEY, (open) =>
        setBox((now) => (open ? 'open' : now && 'over')),
      )
    } catch {
      return null // The worker says what it makes of that.
    }
    const token = await getTurnstileToken()
    if (token) {
      // It would go on to another one at once, which nobody needs, and could ask for a tick again.
      unmountTurnstileWidget()
      setBox(undefined)
    }
    return token
  }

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
    let written = ''
    const reply = () => written.replace(NOTICE, '').trimEnd()

    const change = (part: Partial<Answer>) => {
      if (signal.aborted) return
      setAnswers((all) => all.map((one) => (one.id === id ? { ...one, ...part } : one)))
    }
    const finish = (end: Answer['end']) => {
      if (signal.aborted) return
      change({ end, ended: Date.now() })
      // Not to be typed again.
      if (isRefusal(end)) setDraft((now) => now || question)
      controller.abort()
    }
    const lost = () => finish(reply() ? 'cut' : 'unreachable')

    /** Asks, with these answers and their questions before it, and follows the reply to its end. */
    const follow = async (recent: Answer[]): Promise<Answer['end']> => {
      const messages = [
        ...recent.toReversed().flatMap((one) => [
          { role: 'user' as const, content: one.question },
          { role: 'assistant' as const, content: one.reply.slice(0, LONGEST) },
        ]),
        { role: 'user' as const, content: question },
      ]
      const events = streamAssistantReply(messages, lang, '/methodology', signal, getToken)
      for await (const event of events) {
        if (event.type === 'citations') change({ texts: event.citations })
        else if (event.type === 'token') {
          written += event.content
          change({ reply: reply() })
          // Let through without former answers: they stay out from now on.
          if (recent.length === 0) first.current = id
        } else return endOf(event, reply())
      }
    }

    setAnswers([{ id, question, texts: [], reply: '' }, ...former])
    const limit = window.setTimeout(lost, PATIENCE_MS)
    signal.addEventListener('abort', () => window.clearTimeout(limit))
    try {
      const recent = former.filter((one) => one.id >= first.current).slice(0, RECENT)
      let end = await follow(recent)
      if (end === 'blocked' && recent.length > 0) {
        // The worker looks for tricks in the former answers, too, and takes warm air that can
        // "act as a lid" for one.
        end = await follow([])
      }
      if (end) return finish(end)
    } catch {
      // The connection broke.
    }
    lost()
  }

  return { answers, draft, setDraft, box, ask }
}
