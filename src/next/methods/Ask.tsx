import { useEffect, useRef, useState } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useNow } from '../../hooks/useNow'
import type { ChatCitation } from '../../types/chat'
import { useLang, useT, type Both } from '../lib/lang'
import { href } from '../routes'
import { entryAt, langOf, leadOf, soFar } from './markup'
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
    'This internet connection has used up its questions for today. Come back tomorrow.',
    '이 인터넷 연결로는 오늘 더 물을 수 없습니다. 내일 다시 물어보세요.',
  ],
  used_up: [
    'Today’s answers are used up. Come back tomorrow.',
    '오늘 쓸 수 있는 답이 다 떨어졌습니다. 내일 다시 물어보세요.',
  ],
  turnstile_failed: [
    'We could not make sure that you are a person. If a box to tick has come up, tick it and ask again. An ad blocker can be in the way, too.',
    '사람인지 확인하지 못했습니다. 확인 상자가 보이면 누르고 다시 물어보세요. 광고 차단 프로그램이 막았을 수도 있습니다.',
  ],
}

const whyNot = (end: Refusal): Both =>
  WHY[end] ?? ['No answer came. Try again in a while.', '답이 오지 않았습니다. 잠시 뒤에 다시 물어보세요.']

/** It can take up to a minute: the seconds tell that it goes on. */
function Waiting({ reading }: { reading: boolean }) {
  const t = useT()
  const now = useNow(1000)
  const [since] = useState(now)
  const seconds = Math.max(0, Math.round((now - since) / 1000))
  return (
    <p>
      {reading
        ? t('Reading these texts and writing', '이 글들을 읽고 답을 쓰는 중')
        : t('Sending your question', '질문을 보내는 중')}{' '}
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

/** A question, what the model was given to read, and what it wrote. */
function Exchange({ question, texts, reply, end }: Answer) {
  const t = useT()
  const place = useRef<HTMLElement>(null)
  const refused = isRefusal(end)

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
                : t('What it was given to read', '모델에게 준 글')}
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
          <p>{t(...whyNot(end))}</p>
        ) : reply ? (
          <Reply text={end ? reply : soFar(reply)} />
        ) : (
          <Waiting reading={texts.length > 0} />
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
  const { answers, draft, setDraft, ask } = useAnswers(lang, check)
  const [newest] = answers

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
                'An AI model answers from an earlier version of these texts. It can take up to a minute, and it can be wrong. Where it differs from this page, the page is right.',
                'AI 모델이 이 글들의 예전 판을 읽고 답합니다. 1분까지 걸릴 수 있고, 틀릴 수도 있습니다. 답이 이 화면과 다르면 화면이 맞습니다.',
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
                placeholder={t('Something about the air or our data', '공기나 자료에 대해 궁금한 것')}
                maxLength={LONGEST}
                enterKeyHint="send"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button className="nx-button">{t('Ask', '묻기')}</button>
              <div ref={check} />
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
            <p>
              {t(
                'Your question goes to Cloudflare, where the model runs. We keep it and the answer for 90 days to see where the answers and our texts fall short. A filter masks personal details but misses some, so please leave them out. ',
                '질문은 모델이 도는 Cloudflare로 갑니다. 답과 우리 글의 모자란 점을 찾으려고 질문과 답을 90일 동안 보관합니다. 개인정보는 거르지만 놓칠 수 있으니 적지 말아 주세요. ',
              )}
              <a href={href('/legal/privacy')}>{t('Privacy', '개인정보')}</a>
            </p>
          </div>
        </div>
        <p className="nx-spoken" role="status">
          {newest &&
            (isRefusal(newest.end)
              ? t(...whyNot(newest.end))
              : newest.end
                ? t('The answer is here.', '답이 왔습니다.')
                : t(
                    'Looking for an answer. It can take up to a minute.',
                    '답을 찾고 있습니다. 1분까지 걸릴 수 있습니다.',
                  ))}
        </p>
        {answers.map((answer) => (
          <Exchange key={answer.id} {...answer} />
        ))}
      </div>
    </section>
  )
}
