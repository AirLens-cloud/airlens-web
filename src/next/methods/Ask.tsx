import { useEffect, useRef, useState } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useNow } from '../../hooks/useNow'
import type { ChatCitation } from '../../types/chat'
import { clocksIn } from '../lib/dayAhead'
import { useLang, useT, type Both } from '../lib/lang'
import { soFar } from '../lib/markup'
import { href } from '../routes'
import { entryAt, langOf, leadOf } from './markup'
import Reply from './Reply'
import { isRefusal, LONGEST, useAnswers, type Answer, type Refusal } from './useAnswers'
import './ask.css'

/** We asked these in both languages on December 25, 2026, and the answers were right. */
const TRIES: Both[] = [
  ['What does the range around a forecast mean?', '예보의 범위는 무슨 뜻인가요?'],
  ['How do PM2.5 and PM10 differ?', 'PM2.5와 PM10은 무엇이 다른가요?'],
  ['Why are there more bad days in winter?', '겨울에는 왜 공기가 나쁜 날이 더 많나요?'],
]

const WHY: Partial<Record<Refusal, Both>> = {
  blocked: [
    'It does not take this question. Ask about the air, or about our data.',
    '이 질문에는 답하지 않습니다. 공기나 AirLens의 자료에 대해 물어보세요.',
  ],
  empty: [
    'It could not write an answer to this. Try to ask in other words.',
    '이 질문에는 답을 쓰지 못했습니다. 다른 말로 물어보세요.',
  ],
  rate_limited: [
    'Too many questions within a minute. Wait a little, then ask again.',
    '1분 안에 질문이 너무 많이 왔습니다. 잠시 뒤에 다시 물어보세요.',
  ],
  quota_exceeded: [
    'This internet connection has used up its questions.',
    '이 인터넷 연결로 물을 수 있는 만큼 다 물었습니다.',
  ],
  used_up: ['The answers for the day are used up.', '하루에 쓸 수 있는 답이 다 떨어졌습니다.'],
  turnstile_failed: [
    'We could not make sure that you are a person. If a checkbox has come up, check it and ask again. An ad blocker can be in the way, too.',
    '사람인지 확인하지 못했습니다. 확인 상자가 보이면 누르고 다시 물어보세요. 광고 차단 프로그램이 막았을 수도 있습니다.',
  ],
}

const DAY_MS = 86_400_000

/** `ended`: when it was refused, which can be a while ago. */
function whyNot(end: Refusal, ended: number, now: number): Both {
  const why = WHY[end]
  if (!why) {
    return ['No answer came. Try again in a while.', '답이 오지 않았습니다. 잠시 뒤에 다시 물어보세요.']
  }
  if (end !== 'quota_exceeded' && end !== 'used_up') return why
  // The worker's day begins at midnight UTC, whatever time that is here.
  const again = (Math.floor(ended / DAY_MS) + 1) * DAY_MS
  if (now >= again) return ['You can ask again now.', '이제 다시 물을 수 있습니다.']
  const { clock, tomorrow } = clocksIn(undefined, now)(again)
  return [
    `${why[0]} You can ask again from ${clock}${tomorrow ? ' tomorrow' : ''}.`,
    `${why[1]} ${tomorrow ? '내일 ' : ''}${clock}부터 다시 물을 수 있습니다.`,
  ]
}

/** What is said aloud of a question. `held`: it waits until the reader has checked a box. */
function spokenOf({ end, ended }: Answer, held: boolean, now: number): Both {
  if (isRefusal(end)) return whyNot(end, ended!, now)
  if (end === 'whole') return ['The answer is here.', '답이 왔습니다.']
  if (end) return ['The answer is here, but it breaks off.', '답이 왔지만 도중에 끊겼습니다.']
  if (held) {
    return [
      'A checkbox has come up under your question. Check it to go on.',
      '질문 칸 아래에 확인 상자가 나왔습니다. 누르면 이어집니다.',
    ]
  }
  return [
    'Looking for an answer. It can take a minute or more.',
    '답을 찾고 있습니다. 1분 넘게 걸리기도 합니다.',
  ]
}

/** It can take a minute and more: the seconds tell that it goes on. */
function Waiting({ reading, held }: { reading: boolean; held: boolean }) {
  const t = useT()
  const now = useNow(1000)
  const [since] = useState(now)
  const seconds = Math.max(0, Math.round((now - since) / 1000))
  if (held) return <p>{t('Check the box above to go on.', '위의 확인 상자를 누르면 이어집니다.')}</p>
  return (
    <p>
      {reading
        ? t('Reading these texts and writing', '이 글들을 읽고 답을 쓰는 중')
        : t('Waiting for the answer', '답을 기다리는 중')}{' '}
      <span>{t(`${seconds} s`, `${seconds}초`)}</span>
    </p>
  )
}

function Text({ source_title, source_url }: ChatCitation) {
  const t = useT()
  const lead = source_url ? leadOf(source_url) : undefined
  const entry = lead && entryAt(lead.to)
  const name = entry ? t(...entry) : <span lang="en">{source_title}</span>
  return <li>{lead ? <a href={lead.to}>{name}</a> : name}</li>
}

/** A question, the texts that the model was given, and what it wrote. */
function Exchange({
  question,
  texts,
  reply,
  end,
  ended,
  held,
  now,
}: Answer & { held: boolean; now: number }) {
  const t = useT()
  const place = useRef<HTMLElement>(null)
  const refused = isRefusal(end)
  const written = end ? reply : soFar(reply)

  // It can start below the edge of the screen.
  useEffect(() => {
    place.current!.scrollIntoView({ block: 'nearest' })
  }, [])

  return (
    <article ref={place}>
      <div>
        <h3 lang={langOf(question)}>{question}</h3>
        {texts.length > 0 && (
          <>
            <p>
              {refused
                ? t('These texts may help', '도움이 될 만한 글')
                : t('Texts that it was given', '모델에게 준 글')}
            </p>
            <ol>
              {texts.map((text, at) => (
                <Text key={at} {...text} />
              ))}
            </ol>
          </>
        )}
      </div>
      <div>
        {refused ? (
          <p>{t(...whyNot(end, ended!, now))}</p>
        ) : written ? (
          <Reply text={written} />
        ) : (
          <Waiting reading={texts.length > 0} held={held} />
        )}
        {end === 'cut' && (
          <p>{t('The answer breaks off here.', '답이 여기서 끊겼습니다.')}</p>
        )}
      </div>
    </article>
  )
}

/** A field to ask the assistant something, and its answers, the newest first. */
export default function Ask() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const touch = useMediaQuery('(pointer: coarse)')
  const field = useRef<HTMLTextAreaElement>(null)
  const check = useRef<HTMLDivElement>(null)
  const now = useNow(60_000)
  const { answers, draft, setDraft, box, ask } = useAnswers(lang, check)
  const [newest] = answers
  const held = box === 'open' && newest !== undefined && !newest.end

  // The answer is looked for further down.
  useEffect(() => {
    if (held) check.current!.scrollIntoView({ block: 'nearest' })
  }, [held, newest?.id])

  // Whatever breaks the line asks instead, unless Shift is down. The Enter key alone does not
  // tell: one that ends a Korean syllable is reported in another way by each browser.
  useEffect(() => {
    const area = field.current!
    const listening = new AbortController()
    const { signal } = listening
    let shift = false
    const onKey = (event: KeyboardEvent) => {
      // The keys on a screen have it down wherever a sentence begins.
      shift = event.shiftKey && !touch
    }
    const onInput = (event: InputEvent) => {
      if (event.inputType !== 'insertLineBreak' || shift) return
      event.preventDefault()
      area.form!.requestSubmit()
    }
    area.addEventListener('keydown', onKey, { signal })
    area.addEventListener('beforeinput', onInput, { signal })
    return () => listening.abort()
  }, [touch])

  return (
    <section id="ask" className="nx-chat">
      <div className="nx-wrap nx-section">
        <div>
          <div>
            <h2>{t('Ask a question', '물어보기')}</h2>
            <p className="nx-lead">
              {t(
                'An AI model answers from a copy of these texts, which can be older than the page, and for some questions from our estimates. It can take a minute or more, and it can be wrong. Where it differs from this page, the page is right.',
                'AI 모델이 이 글들의 사본을 읽고 답합니다. 사본은 이 화면보다 오래된 것일 수 있습니다. 질문에 따라 AirLens의 추정값도 함께 봅니다. 1분 넘게 걸리기도 하고, 틀릴 수도 있습니다. 답이 이 화면과 다르면 화면이 맞습니다.',
              )}
            </p>
          </div>
          <div>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const question = draft.trim()
                if (!question) return field.current!.focus()
                // What comes is below: the keyboard of a phone gives way to it.
                if (touch) field.current!.blur()
                setDraft('')
                void ask(question)
              }}
            >
              <textarea
                ref={field}
                aria-label={t('Your question', '질문')}
                aria-describedby="nx-chat-note"
                placeholder={t('Something about the air or our data', '공기나 자료에 대해 궁금한 것')}
                maxLength={LONGEST}
                enterKeyHint="send"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button className="nx-button">{t('Ask', '묻기')}</button>
              <div ref={check} data-box={box} />
            </form>
            <ul>
              {TRIES.map((question) => (
                <li key={question[0]}>
                  <button type="button" onClick={() => void ask(t(...question))}>
                    {t(...question)}
                  </button>
                </li>
              ))}
            </ul>
            <p id="nx-chat-note">
              {t(
                'Your question goes to Cloudflare, where the model runs, along with the last few questions and answers here. We keep them for 90 days to see where the answers and our texts fall short. A filter masks personal details but misses some, so please leave them out. ',
                '질문은 여기서 앞서 묻고 받은 답 몇 개와 함께 모델이 도는 Cloudflare로 갑니다. 답과 우리 글의 모자란 점을 찾으려고 질문과 답을 90일 동안 보관합니다. 개인정보는 거르지만 놓칠 수 있으니 적지 말아 주세요. ',
              )}
              <a href={href('/legal/privacy')}>{t('Privacy', '개인정보')}</a>
            </p>
          </div>
        </div>
        <p className="nx-spoken" role="status">
          {newest && t(...spokenOf(newest, held, now))}
        </p>
        {answers.map((answer) => (
          <Exchange key={answer.id} {...answer} held={held} now={now} />
        ))}
      </div>
    </section>
  )
}
