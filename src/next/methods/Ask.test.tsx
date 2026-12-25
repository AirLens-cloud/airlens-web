import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TURNSTILE_SITE_KEY } from '../../lib/config/dataSources'
import type { ChatRefusal, ChatStreamEvent } from '../../types/chat'
import { useLang } from '../lib/lang'
import Ask from './Ask'

/** What reached the assistant, and a way to let it answer. */
interface Request {
  messages: { role: string; content: string }[]
  lang: string
  page: string
  signal: AbortSignal
  /** That the reader is a person. Not asked for in a session. */
  token: string | null | undefined
  say: (...events: (ChatStreamEvent | Error | 'end')[]) => Promise<void>
}
const sent = vi.hoisted(() => [] as Request[])
const session = vi.hoisted(() => ({ open: false }))
vi.mock('../../api/assistant', () => ({
  async *streamAssistantReply(
    messages: Request['messages'],
    lang: string,
    page: string,
    signal: AbortSignal,
    getToken: () => Promise<string | null>,
  ) {
    const token = session.open ? undefined : await getToken()
    if (signal.aborted) return
    const events: Parameters<Request['say']> = []
    let wake = () => {}
    const say: Request['say'] = async (...more) => {
      await act(async () => {
        events.push(...more)
        wake()
      })
    }
    sent.push({ messages, lang, page, signal, token, say })
    for (;;) {
      const event = events.shift()
      if (event === 'end') return
      if (event instanceof Error) throw event
      if (event) yield event
      else await new Promise<void>((resolve) => (wake = resolve))
    }
  },
}))
const check = vi.hoisted(() => ({
  mountTurnstileWidget: vi.fn<(place: HTMLElement, key: string, onBox: (open: boolean) => void) => Promise<void>>(),
  getTurnstileToken: vi.fn<() => Promise<string | null>>(),
  unmountTurnstileWidget: vi.fn(),
}))
vi.mock('../../lib/turnstile', () => check)

const token = (content: string): ChatStreamEvent => ({ type: 'token', content })
const done = (more: Partial<Extract<ChatStreamEvent, { type: 'done' }>> = {}): ChatStreamEvent => ({
  type: 'done',
  budget: 'ok',
  intent: 'general',
  finish_reason: 'stop',
  ...more,
})
const refused = (why: ChatRefusal) => done({ budget: 'exhausted', refused: why })
const texts: ChatStreamEvent = {
  type: 'citations',
  citations: [
    { source_title: 'Grid vs. station', source_url: '/methodology#grid-vs-station', relevance: 0.6 },
    { source_title: 'AI Disclaimer', source_url: '/legal/ai-disclaimer', relevance: 0.5 },
    { source_title: 'Nowhere', source_url: '/nowhere', relevance: 0.4 },
    { source_title: 'No address', source_url: null, relevance: null },
  ],
}

/** What was brought into view. */
let shown: ReturnType<typeof vi.fn<Element['scrollIntoView']>>
let touch: boolean
/** Those who want to know when it changes. */
const following = new Set<() => void>()

beforeEach(() => {
  sent.length = 0
  touch = false
  shown = vi.fn()
  session.open = false
  check.mountTurnstileWidget.mockReset().mockResolvedValue(undefined)
  check.getTurnstileToken.mockReset().mockResolvedValue('sign')
  check.unmountTurnstileWidget.mockReset()
  useLang.setState({ lang: 'en' })
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: touch && query === '(pointer: coarse)',
    addEventListener: (_: string, change: () => void) => following.add(change),
    removeEventListener: (_: string, change: () => void) => following.delete(change),
  }))
  Element.prototype.scrollIntoView = shown
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const field = () => screen.getByRole<HTMLTextAreaElement>('textbox')
const write = (text: string) => fireEvent.change(field(), { target: { value: text } })
/** Asks, and waits until the question is on its way. */
const ask = async (
  question: string,
  press: () => unknown = () => fireEvent.click(screen.getByText('Ask')),
) => {
  write(question)
  await act(async () => press())
  return sent.at(-1)!
}
/** What the Enter key does in a field of several lines. False when it is taken for another use. */
const lineBreak = () =>
  fireEvent(
    field(),
    new InputEvent('beforeinput', { inputType: 'insertLineBreak', bubbles: true, cancelable: true }),
  )
const answers = () => screen.queryAllByRole('article')
/** What stands on the right of an answer. */
const outcome = (at = 0) => answers()[at].lastElementChild!.textContent
const status = () => screen.getByRole('status').textContent
/** Holds the sign of a person back until it is given. */
const holdSign = () => {
  let give = (_: string | null) => {}
  check.getTurnstileToken.mockReturnValueOnce(new Promise((resolve) => (give = resolve)))
  return (token: string | null) => act(async () => give(token))
}

it('sends nothing to anyone before there is a question', async () => {
  render(<Ask />)
  expect(check.mountTurnstileWidget).not.toHaveBeenCalled()
  await act(async () => fireEvent.click(screen.getByText('Ask')))
  await ask('  \n ')
  expect(document.activeElement).toBe(field())
  expect(check.mountTurnstileWidget).not.toHaveBeenCalled()
  expect(sent).toEqual([])
  expect(status()).toBe('')
  // Where it will go stands there before, and is read out with the field.
  const note = document.getElementById(field().getAttribute('aria-describedby')!)!
  expect(note.textContent).toMatch(/^Your question goes to Cloudflare/)
  expect(within(note).getByText('Privacy').getAttribute('href')).toBe('/legal/privacy')

  const { messages, lang, page } = await ask('  Why is it hazy? ')
  const place = field().form!.lastElementChild
  expect(check.mountTurnstileWidget.mock.calls).toEqual([
    [place, TURNSTILE_SITE_KEY, expect.any(Function)],
  ])
  expect([messages, lang, page]).toEqual([
    [{ role: 'user', content: 'Why is it hazy?' }],
    'en',
    '/methodology',
  ])
  expect(field().value).toBe('')
})

it('goes on without the check, which the worker has a word for', async () => {
  check.mountTurnstileWidget.mockRejectedValue(new Error('blocked'))
  render(<Ask />)
  const { token, say } = await ask('Why?')
  expect(token).toBeNull()
  await say(refused('turnstile_failed'))
  expect(outcome()).toMatch(/^We could not make sure that you are a person\./)
})

it('has the check there only for as long as a question needs it', async () => {
  const give = holdSign()
  render(<Ask />)
  await ask('Why?')
  expect(sent).toEqual([])
  expect(check.unmountTurnstileWidget).not.toHaveBeenCalled()
  await give('the sign')
  expect(sent[0].token).toBe('the sign')
  expect(check.unmountTurnstileWidget).toHaveBeenCalledOnce()
  // In a session there is nothing to check.
  session.open = true
  await ask('And when?')
  expect(sent).toHaveLength(2)
  expect(check.mountTurnstileWidget).toHaveBeenCalledOnce()
})

it('says that a question waits for a box to be checked', async () => {
  const give = holdSign()
  render(<Ask />)
  await ask('Why?')
  expect(outcome()).toBe('Waiting for the answer 0 s')
  const [place, , onBox] = check.mountTurnstileWidget.mock.calls[0]
  expect(place.hasAttribute('data-box')).toBe(false)
  shown.mockClear()
  act(() => onBox(true))
  expect(place.hasAttribute('data-box')).toBe(true)
  expect(shown.mock.contexts).toEqual([place])
  expect(shown).toHaveBeenCalledWith({ block: 'nearest' })
  expect(outcome()).toBe('Check the box above to go on.')
  expect(status()).toBe('A checkbox has come up under your question. Check it to go on.')

  // Checked: it stands there until the sign comes.
  act(() => onBox(false))
  expect(place.hasAttribute('data-box')).toBe(true)
  expect(outcome()).toBe('Waiting for the answer 0 s')
  expect(status()).toMatch(/^Looking for an answer\./)
  await give('the sign')
  expect(place.hasAttribute('data-box')).toBe(false)
  // In whichever order the two are told.
  act(() => onBox(false))
  expect(place.hasAttribute('data-box')).toBe(false)
})

it('shows the box to the question that has overtaken another, too', async () => {
  holdSign()
  holdSign()
  render(<Ask />)
  await ask('One')
  const [place, , onBox] = check.mountTurnstileWidget.mock.calls[0]
  act(() => onBox(true))
  shown.mockClear()
  await ask('Two')
  expect(shown.mock.contexts).toEqual([answers()[0], place])
  expect(outcome()).toBe('Check the box above to go on.')
})

it('leaves the page where it is when a box comes up that no question waits for', async () => {
  check.getTurnstileToken.mockResolvedValueOnce(null)
  render(<Ask />)
  const { token, say } = await ask('Why?')
  expect(token).toBeNull()
  await say(refused('turnstile_failed'))
  // It is still there to be checked.
  expect(check.unmountTurnstileWidget).not.toHaveBeenCalled()
  const [place, , onBox] = check.mountTurnstileWidget.mock.calls[0]
  shown.mockClear()
  act(() => onBox(true))
  expect(place.hasAttribute('data-box')).toBe(true)
  expect(shown).not.toHaveBeenCalled()
  expect(status()).toMatch(/^We could not make sure that you are a person\./)
  // The next question does.
  holdSign()
  await ask('Why?')
  expect(shown.mock.contexts).toEqual([answers()[0], place])
  expect(outcome()).toBe('Check the box above to go on.')
  // And one that is asked after it was checked does not.
  act(() => onBox(false))
  shown.mockClear()
  holdSign()
  await ask('Why?')
  expect(shown.mock.contexts).toEqual([answers()[0]])
  expect(outcome()).toBe('Waiting for the answer 0 s')
})

it('shows the texts that the model was given, then what it writes, and says so aloud', async () => {
  vi.useFakeTimers()
  render(<Ask />)
  const { say } = await ask('Why?')
  expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Why?')
  expect(shown).toHaveBeenCalledWith({ block: 'nearest' })
  expect(outcome()).toBe('Waiting for the answer 0 s')
  await act(async () => vi.advanceTimersByTimeAsync(12_000))
  expect(outcome()).toBe('Waiting for the answer 12 s')
  expect(status()).toBe('Looking for an answer. It can take a minute or more.')

  await say(texts)
  expect(outcome()).toBe('Reading these texts and writing 12 s')
  expect(within(answers()[0]).getByText('Texts that it was given')).toBeDefined()
  const list = within(answers()[0]).getAllByRole('listitem')
  // By the names that they have here, if they do. The others are in English.
  expect(list.map((item) => item.textContent)).toEqual([
    'A cell or a station',
    'AI Disclaimer',
    'Nowhere',
    'No address',
  ])
  expect(list.map((item) => item.querySelector('a')?.getAttribute('href'))).toEqual([
    '#grid-vs-station',
    '/legal/ai-disclaimer',
    undefined,
    undefined,
  ])
  expect(list.map((item) => item.querySelector('[lang]')?.getAttribute('lang'))).toEqual([
    undefined,
    'en',
    'en',
    'en',
  ])

  await say(token('\n'))
  expect(outcome()).toBe('Reading these texts and writing 12 s')
  await say(token('It is **both**'), token(' [1, 2].\n\n1. See [/tod'))
  expect(outcome()).toBe('It is both [1, 2].See ')
  expect(status()).toBe('Looking for an answer. It can take a minute or more.')
  await say(token('ay](/today), [the data (/trust)](/trust) or [them](https://example.com).'), done())
  expect(outcome()).toBe('It is both [1, 2].See Today, the data or them.')
  expect(status()).toBe('The answer is here.')
  const reply = answers()[0].lastElementChild!
  expect([...reply.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
    '/today',
    '/trust',
  ])
  expect(reply.querySelector('b')!.textContent).toBe('both')
  // Nothing more comes of it.
  expect(shown).toHaveBeenCalledOnce()
  await act(async () => vi.advanceTimersByTimeAsync(200_000))
  expect(status()).toBe('The answer is here.')
})

it('calls a link by what it leads to when it has no name of its own', async () => {
  render(<Ask />)
  const { say } = await ask('Why?')
  await say(token('See [/glossary#pm25](/glossary#pm25), [(/trust)](/trust) and [the map](/globe).'), done())
  expect(outcome()).toBe('See PM2.5, Trust and the map.')
})

it('draws lists as lists, with their own numbers', async () => {
  render(<Ask />)
  const { say } = await ask('Why?')
  await say(token('Two things\nto know:\n3. One\n   * <b>small</b>\n4. Two\n\nThat is all.'), done())
  expect(answers()[0].querySelector('.nx-marked')!.innerHTML).toBe(
    '<p>Two things<br>to know:</p>' +
      '<ol start="3"><li>One<ul><li>&lt;b&gt;small&lt;/b&gt;</li></ul></li><li>Two</li></ol>' +
      '<p>That is all.</p>',
  )
})

it('asks with the Enter key, unless Shift is down', async () => {
  render(<Ask />)
  write('Why?')
  fireEvent.keyDown(field(), { key: 'Enter', shiftKey: true })
  expect(lineBreak()).toBe(true)
  // Whatever else is written stays what it is.
  fireEvent.keyDown(field(), { key: 'a' })
  const typed = new InputEvent('beforeinput', { inputType: 'insertText', bubbles: true, cancelable: true })
  expect(fireEvent(field(), typed)).toBe(true)
  expect(sent).toEqual([])

  field().focus()
  await ask('Why?', () => expect(lineBreak()).toBe(false))
  expect(sent).toHaveLength(1)
  expect(document.activeElement).toBe(field())
})

it('lets the keyboard of a phone go, whose keys have Shift down of themselves', async () => {
  touch = true
  render(<Ask />)
  expect(field().getAttribute('enterkeyhint')).toBe('send')
  field().focus()
  await ask('Why?', () => {
    fireEvent.keyDown(field(), { key: 'Enter', shiftKey: true })
    expect(lineBreak()).toBe(false)
  })
  expect(sent).toHaveLength(1)
  expect(document.activeElement).not.toBe(field())

  // With a keyboard on its desk, Shift says something again.
  touch = false
  act(() => following.forEach((change) => change()))
  write('And when?')
  fireEvent.keyDown(field(), { key: 'Enter', shiftKey: true })
  expect(lineBreak()).toBe(true)
  await act(async () => {
    fireEvent.keyDown(field(), { key: 'Enter' })
    lineBreak()
  })
  expect(sent).toHaveLength(2)
})

it('asks a question to try at once, and leaves the one that is being written', async () => {
  render(<Ask />)
  write('Something else')
  await act(async () => fireEvent.click(screen.getByText('How do PM2.5 and PM10 differ?')))
  expect(sent[0].messages).toEqual([{ role: 'user', content: 'How do PM2.5 and PM10 differ?' }])
  expect(field().value).toBe('Something else')
})

it.each<[ChatRefusal, RegExp, string]>([
  ['blocked', /^It does not take this question\./, '이 질문에는 답하지 않습니다.'],
  ['rate_limited', /^Too many questions within a minute\./, '1분 안에 질문이 너무 많이 왔습니다.'],
  ['quota_exceeded', /^This internet connection has used up/, '이 인터넷 연결로 물을 수 있는 만큼 다 물었습니다.'],
  ['turnstile_failed', /^We could not make sure that you are a person\./, '사람인지 확인하지 못했습니다.'],
  ['quota_unavailable', /^No answer came\./, '답이 오지 않았습니다.'],
  ['invalid_body', /^No answer came\./, '답이 오지 않았습니다.'],
  ['unreachable', /^No answer came\./, '답이 오지 않았습니다.'],
])('says why there is no answer and gives the question back: %s', async (why, en, ko) => {
  render(<Ask />)
  const { say } = await ask('Why?')
  await say(refused(why))
  expect(sent).toHaveLength(1)
  expect(outcome()).toMatch(en)
  expect(status()).toBe(outcome())
  expect(field().value).toBe('Why?')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(outcome()!.startsWith(ko)).toBe(true)
  expect(status()).toBe(outcome())
})

it.each([
  // It is 8:30 there, and then noon.
  ['Asia/Seoul', '2026-12-24T23:30:00Z', 'from 09:00.', '습니다. 09:00부터'],
  ['Asia/Seoul', '2026-12-25T03:00:00Z', 'from 09:00 tomorrow.', '습니다. 내일 09:00부터'],
  ['America/New_York', '2026-12-25T03:00:00Z', 'from 19:00 tomorrow.', '습니다. 내일 19:00부터'],
  // The very moment at which a day begins.
  ['UTC', '2026-12-25T00:00:00Z', 'from 00:00 tomorrow.', '습니다. 내일 00:00부터'],
])('says from when on there are answers again, by the clock of the reader: %s, %s', async (zone, now, en, ko) => {
  vi.stubEnv('TZ', zone)
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(now) })
  render(<Ask />)
  for (const none of [refused('quota_exceeded'), done({ budget: 'exhausted' })]) {
    const { say } = await ask('Why?')
    await say(none)
    expect(outcome()!.endsWith(en)).toBe(true)
    act(() => useLang.setState({ lang: 'ko' }))
    expect(outcome()).toContain(ko)
    act(() => useLang.setState({ lang: 'en' }))
  }
})

it('says that one can ask again once it is time', async () => {
  vi.stubEnv('TZ', 'Asia/Seoul')
  vi.useFakeTimers({ now: Date.parse('2026-12-24T23:50:00Z') })
  render(<Ask />)
  await (await ask('Why?')).say(refused('quota_exceeded'))
  expect(outcome()).toMatch(/ from 09:00\.$/)
  await act(() => vi.advanceTimersByTimeAsync(9 * 60_000))
  expect(outcome()).toMatch(/ from 09:00\.$/)
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(outcome()).toBe('You can ask again now.')
  expect(status()).toBe('You can ask again now.')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(outcome()).toBe('이제 다시 물을 수 있습니다.')
})

it('leaves alone what has been written meanwhile', async () => {
  render(<Ask />)
  const { say } = await ask('Why?')
  write('And when?')
  await say(refused('unreachable'))
  expect(field().value).toBe('And when?')
})

it('does not show what the worker says for itself, in both languages at once', async () => {
  render(<Ask />)
  const { say } = await ask('Why?')
  await say(texts, token('[AirLens] Today’s budget is used up.\n[AirLens] 오늘 예산을…\n- Station'))
  expect(outcome()).toMatch(/^Reading these texts/)
  await say(done({ budget: 'exhausted' }))
  expect(outcome()).toMatch(/^The answers for the day are used up\. You can ask again from \d\d:\d\d/)
  expect(within(answers()[0]).getByText('These texts may help')).toBeDefined()

  const next = await ask('What?')
  await next.say(token('[AirLens] The assistant could not produce an answer.'), done())
  expect(outcome()).toMatch(/^It could not write an answer to this\./)
  const last = await ask('Who?')
  await last.say(done())
  expect(outcome()).toMatch(/^It could not write an answer to this\./)
})

it.each<[string, (ChatStreamEvent | Error | 'end')[]]>([
  ['the model came to its limit', [done({ finish_reason: 'length' })]],
  ['the model broke off', [done({ finish_reason: null })]],
  // The worker says so right behind the last word.
  ['the worker stopped it', [token('[AirLens] This response was stopped.'), done({ finish_reason: 'blocked' })]],
  ['the connection broke', [new Error('network')]],
  ['it ended without a word', ['end']],
])('says that an answer breaks off: %s', async (_, events) => {
  render(<Ask />)
  const { say } = await ask('Why?')
  await say(token('Because of [1'), ...events)
  // What was held back as half written, too: nothing more will come.
  expect(outcome()).toBe('Because of [1The answer breaks off here.')
  expect(status()).toBe('The answer is here, but it breaks off.')
  expect(field().value).toBe('')
})

it('does not call it an answer when the connection breaks before the first word of one', async () => {
  render(<Ask />)
  const { say } = await ask('Why?')
  await say(token(' \n'), token('[AirLens] The assistant'), new Error('network'))
  expect(outcome()).toMatch(/^No answer came\./)
})

it('waits for two minutes', async () => {
  vi.useFakeTimers()
  render(<Ask />)
  const first = await ask('Why?')
  await act(async () => vi.advanceTimersByTimeAsync(119_000))
  expect(outcome()).toBe('Waiting for the answer 119 s')
  expect(first.signal.aborted).toBe(false)
  await act(async () => vi.advanceTimersByTimeAsync(1_000))
  expect(outcome()).toMatch(/^No answer came\./)
  expect(first.signal.aborted).toBe(true)
  // The wait begins anew with every question.
  const second = await ask('Why?')
  await act(async () => vi.advanceTimersByTimeAsync(119_000))
  await second.say(token('Because of'))
  await act(async () => vi.advanceTimersByTimeAsync(1_000))
  expect(outcome()).toBe('Because ofThe answer breaks off here.')
})

it('sends along what was answered, the oldest first, and nothing else', async () => {
  render(<Ask />)
  const long = 'x'.repeat(2500)
  await (await ask('One')).say(token(long), done())
  await (await ask('Two')).say(refused('unreachable'))
  // It is still being written when the next one comes.
  const third = await ask('Three')
  await third.say(token('Half of'))
  const { messages } = await ask('Four')
  expect(third.signal.aborted).toBe(true)
  expect(status()).toMatch(/^Looking for an answer\./)
  expect(messages).toEqual([
    { role: 'user', content: 'One' },
    // No longer than the worker takes.
    { role: 'assistant', content: long.slice(0, 2000) },
    { role: 'user', content: 'Three' },
    { role: 'assistant', content: 'Half of' },
    { role: 'user', content: 'Four' },
  ])
  // The newest is on top. What had no answer is gone, and the one that was cut short says so.
  const asked = () => screen.getAllByRole('heading', { level: 3 }).map((name) => name.textContent)
  expect(asked()).toEqual(['Four', 'Three', 'One'])
  expect(outcome(1)).toBe('Half ofThe answer breaks off here.')
  // Nor does it go on.
  await third.say(token(' it'), done())
  expect(outcome(1)).toBe('Half ofThe answer breaks off here.')

  // One that had said nothing yet leaves nothing behind.
  await sent.at(-1)!.say(token('\n'))
  await ask('Five')
  expect(asked()).toEqual(['Five', 'Three', 'One'])
  expect(sent.at(-1)!.messages).toHaveLength(5)
})

it('sends along the last four answers', async () => {
  render(<Ask />)
  for (const name of ['One', 'Two', 'Three', 'Four', 'Five']) {
    await (await ask(name)).say(token(`${name}!`), done())
  }
  const { messages } = await ask('Six')
  expect(messages.map(({ content }) => content)).toEqual([
    'Two',
    'Two!',
    'Three',
    'Three!',
    'Four',
    'Four!',
    'Five',
    'Five!',
    'Six',
  ])
})

it('leaves the former answers out once the worker takes one of them for a trick', async () => {
  render(<Ask />)
  await (await ask('One')).say(token('Warm air can act as a lid.'), done())
  const two = await ask('Two')
  expect(two.messages).toHaveLength(3)
  await two.say(refused('blocked'))
  const again = sent.at(-1)!
  expect(again.messages).toEqual([{ role: 'user', content: 'Two' }])
  expect(outcome()).toBe('Waiting for the answer 0 s')
  await again.say(token('Yes.'), done())
  expect(outcome()).toBe('Yes.')
  expect(field().value).toBe('')
  // What came since goes along.
  const { messages } = await ask('Three')
  expect(messages.map(({ content }) => content)).toEqual(['Two', 'Yes.', 'Three'])
  expect(sent).toHaveLength(4)
})

it.each<[ChatRefusal, RegExp]>([
  ['blocked', /^It does not take this question\./],
  // This says nothing about them.
  ['rate_limited', /^Too many questions within a minute\./],
])('keeps them when it was not for them: %s', async (why, en) => {
  render(<Ask />)
  await (await ask('One')).say(token('Yes.'), done())
  await (await ask('Two')).say(refused('blocked'))
  await sent.at(-1)!.say(refused(why))
  expect(sent).toHaveLength(3)
  expect(outcome()).toMatch(en)
  expect(field().value).toBe('Two')
  const { messages } = await ask('Three')
  expect(messages.map(({ content }) => content)).toEqual(['One', 'Yes.', 'Three'])
})

it('drops a question that another one overtakes', async () => {
  const give = holdSign()
  render(<Ask />)
  await ask('One')
  await ask('Two')
  await give('sign')
  // It was not sent yet.
  expect(sent.map(({ messages }) => messages)).toEqual([[{ role: 'user', content: 'Two' }]])

  const two = sent[0]
  await ask('Three')
  await two.say(refused('unreachable'))
  expect(outcome()).toMatch(/^Waiting for the answer/)
  expect(field().value).toBe('')
})

it('leaves them out as well after an answer that was cut short', async () => {
  render(<Ask />)
  await (await ask('One')).say(token('Warm air can act as a lid.'), done())
  await (await ask('Two')).say(refused('blocked'))
  await sent.at(-1)!.say(token('Yes, bec'), 'end')
  expect(outcome()).toBe('Yes, becThe answer breaks off here.')
  const { messages } = await ask('Three')
  expect(messages.map(({ content }) => content)).toEqual(['Two', 'Yes, bec', 'Three'])
})

it('goes on waiting while there is nothing to read', async () => {
  render(<Ask />)
  const { say } = await ask('Why?')
  await say(token('**'))
  expect(outcome()).toMatch(/^Waiting for the answer/)
  await say(token('Cold** air'))
  expect(outcome()).toBe('Cold air')
})

it('keeps no clock for a question that another one has overtaken', async () => {
  vi.useFakeTimers()
  render(<Ask />)
  await ask('One')
  const clocks = vi.getTimerCount()
  expect(clocks).toBeGreaterThan(0)
  await ask('Two')
  expect(vi.getTimerCount()).toBe(clocks)
})

it('stops when the reader leaves', async () => {
  const first = render(<Ask />)
  const { signal } = await ask('Why?')
  first.unmount()
  expect(signal.aborted).toBe(true)

  // The check goes too, even when its sign has not come yet.
  holdSign()
  const second = render(<Ask />)
  await ask('Why?')
  check.unmountTurnstileWidget.mockClear()
  second.unmount()
  expect(check.unmountTurnstileWidget).toHaveBeenCalledOnce()
})

it('asks and answers in Korean', async () => {
  useLang.setState({ lang: 'ko' })
  render(<Ask />)
  expect(screen.getByRole('textbox', { name: '질문' }).getAttribute('maxlength')).toBe('2000')
  const { lang, say } = await ask('왜요?', () => fireEvent.click(screen.getByText('묻기')))
  expect(lang).toBe('ko')
  expect(outcome()).toBe('답을 기다리는 중 0초')
  await say(texts, token('[/today](/today)에서 보세요.'))
  expect(within(answers()[0]).getByText('칸과 지점')).toBeDefined()
  expect(outcome()).toBe('오늘에서 보세요.')
  await say(done())
  expect(status()).toBe('답이 왔습니다.')
  // Read aloud, they stay Korean on an English page.
  act(() => useLang.setState({ lang: 'en' }))
  expect(screen.getByRole('heading', { level: 3 }).lang).toBe('ko')
  expect(answers()[0].querySelector<HTMLElement>('.nx-marked')!.lang).toBe('ko')
  expect(within(answers()[0]).getByText('A cell or a station')).toBeDefined()
})
