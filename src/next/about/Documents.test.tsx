import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLang } from '../lib/lang'
import { DOCUMENT_NAMES, type DocumentId } from '../routes'
import Documents from './Documents'
import { asWritten, lostLinks } from './leads'
import { MODELS } from './models'
import { DOCS } from './texts'

const ALL = Object.keys(DOCUMENT_NAMES) as DocumentId[]

const article = () => document.querySelector('article')!
/** The name of the document that is open. */
const title = () => within(article()).getAllByRole('heading', { level: 2 })[0]
const nav = () => screen.getByRole('navigation')
const link = (name: string) => within(nav()).getByRole('link', { name })
const marked = () =>
  [...nav().querySelectorAll('[aria-current="page"]')].map((one) => one.textContent)
const note = () => article().querySelector('.nx-lead + p')!.textContent.trim()

/** What the browser would have done itself. */
let left: boolean[]
const go = (event: Event) => {
  left.push(!event.defaultPrevented)
  event.preventDefault() // jsdom cannot go anywhere.
}
/** What was scrolled to, what stood there at that time, and how. */
const scrolled = vi.fn<(to: Element, text: string, how: unknown) => void>()

beforeEach(() => {
  left = []
  window.addEventListener('click', go)
  scrolled.mockReset()
  Element.prototype.scrollIntoView = function (how) {
    scrolled(this, this.textContent, how)
  }
  window.history.replaceState(null, '', '/about')
  useLang.setState({ lang: 'en' })
})
afterEach(() => {
  cleanup()
  window.removeEventListener('click', go)
  document.body.replaceChildren()
})

describe('which of them is open', () => {
  it('is the first where the address names none, and the title is that of the screen', () => {
    render(<Documents />)
    expect(title().textContent).toBe('Privacy')
    expect(marked()).toEqual(['Privacy'])
    expect(document.title).toBe('Who we are · AirLens')
  })

  it.each(ALL)('is %s where the address says so', (doc) => {
    render(<Documents asked={doc} />)
    const [en, ko] = DOCUMENT_NAMES[doc]
    expect(title().textContent).toBe(en)
    expect(marked()).toEqual([en])
    expect(document.title).toBe(`${en} · AirLens`)
    const parts = doc === 'model-card' ? MODELS.length : DOCS[doc].parts.length
    expect(parts).toBeGreaterThan(2)
    expect(article().querySelectorAll('section h3')).toHaveLength(parts)
    act(() => useLang.setState({ lang: 'ko' }))
    expect(title().textContent).toBe(ko)
    expect(document.title).toBe(`${ko} · AirLens`)
  })

  it('says that no lawyer has read it, and which language is missing', () => {
    render(<Documents asked="terms" />)
    expect(note()).toBe(
      'Draft 0.1, not checked by a lawyer yet. Last changed on December 25, 2026. It has not been written in Korean yet.',
    )
    expect(article().querySelector('section [lang="en"]')).not.toBeNull()
    act(() => useLang.setState({ lang: 'ko' }))
    expect(note()).toBe(
      '초안 0.1이고 아직 변호사 검토를 받지 않았습니다. 마지막으로 고친 날은 2026년 12월 25일입니다. 한국어판이 아직 없어 영어 원문을 그대로 싣습니다.',
    )
    // Its headings are there in Korean, and what is below them says that it is English.
    expect(article().querySelector('section h3')!.textContent).toBe('적용 범위')
    expect(article().querySelector('section [lang="en"]')!.textContent).toMatch(/^This website/)
  })
})

describe('a link to another of them', () => {
  it('changes what is here and the address, and nothing else of that', () => {
    window.history.replaceState(null, '', '/about?lang=ko#faq')
    useLang.setState({ lang: 'ko' })
    render(<Documents />)
    const before = window.history.length
    fireEvent.click(link('이용약관'))
    expect(left).toEqual([false])
    expect(window.location.href).toBe('http://localhost:3000/legal/terms?lang=ko')
    expect(window.history.length).toBe(before + 1)
    expect(title().textContent).toBe('이용약관')
    expect(marked()).toEqual(['이용약관'])
    expect(document.title).toBe('이용약관 · AirLens')
    // Whoever cannot see it is told where they are now.
    expect(document.activeElement).toBe(title())
    // By then the new text is there: it has another length.
    expect(scrolled.mock.calls).toEqual([[title(), '이용약관', { behavior: 'instant' }]])
  })

  it('takes the reader up to it once more, but leaves nothing to go back over', () => {
    window.history.replaceState(null, '', '/legal/terms')
    render(<Documents asked="terms" />)
    const before = window.history.length
    fireEvent.click(link('Terms'))
    expect(window.history.length).toBe(before)
    expect(scrolled).toHaveBeenCalledOnce()
  })

  it('is followed wherever on the screen it is', () => {
    render(
      <>
        <a href="/legal/privacy#x">
          <b>At the foot of the page</b>
        </a>
        <Documents asked="aup" />
      </>,
    )
    fireEvent.click(screen.getByText('At the foot of the page'))
    expect(left).toEqual([false])
    expect(title().textContent).toBe('Privacy')
    expect(window.location.href).toBe('http://localhost:3000/legal/privacy')
    // In one of the texts.
    cleanup()
    render(<Documents asked="terms" />)
    fireEvent.click(within(article()).getByRole('link', { name: 'Acceptable use' }))
    expect(title().textContent).toBe('Acceptable use')
  })

  it('is left to the browser with a key that opens it elsewhere', () => {
    render(<Documents />)
    for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']) {
      fireEvent.click(link('Terms'), { [key]: true })
    }
    expect(left).toEqual([true, true, true, true])
    expect(title().textContent).toBe('Privacy')
  })

  it.each([
    ['another screen', '/trust#api'],
    ['the top of this one', '/about'],
    ['a document that there is not', '/legal/nothing'],
    ['one of another site', 'https://example.com/legal/terms'],
  ])('is not what a link to %s is', (_what, to) => {
    render(
      <>
        <a href={to}>Elsewhere</a>
        <Documents />
      </>,
    )
    fireEvent.click(screen.getByText('Elsewhere'))
    expect(left).toEqual([true])
    expect(title().textContent).toBe('Privacy')
  })

  it('is left alone when something else has taken the click', () => {
    render(
      <>
        <a href="/legal/terms" onClick={(event) => event.preventDefault()}>
          Taken
        </a>
        <Documents />
      </>,
    )
    fireEvent.click(screen.getByText('Taken'))
    expect(title().textContent).toBe('Privacy')
    expect(window.location.pathname).toBe('/about')
  })

  it('can be taken back, and a click that is on no link does nothing', () => {
    render(<Documents />)
    fireEvent.click(link('Model card'))
    fireEvent.click(title())
    expect(title().textContent).toBe('Model card')
    window.history.replaceState(null, '', '/about')
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
    expect(title().textContent).toBe('Privacy')
    expect(document.title).toBe('Who we are · AirLens')
    window.history.replaceState(null, '', '/legal/aup')
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
    expect(title().textContent).toBe('Acceptable use')
  })

  it('has the text back before the browser looks for the place where the reader was', () => {
    render(<Documents />)
    fireEvent.click(link('Data contribution'))
    let atOnce: string | null = null
    const look = () => (atOnce = title().textContent)
    window.addEventListener('popstate', look)
    window.history.replaceState(null, '', '/legal/privacy')
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
    window.removeEventListener('popstate', look)
    expect(atOnce).toBe('Privacy')
  })

  it('is a link like any other once this is gone', () => {
    const { unmount } = render(<Documents />)
    unmount()
    const other = document.body.appendChild(document.createElement('a'))
    other.href = '/legal/terms'
    fireEvent.click(other)
    expect(left).toEqual([true])
  })
})

describe('what they say', () => {
  // The assistant's server may keep the exchanges only while these are there
  // (workers/assistant/wrangler.toml).
  it.each([
    'keeps a copy of those exchanges',
    'Masking happens in the same request, before anything is written',
    'destroyed after 90 days',
    'cannot honour a request to delete a specific one',
    'derived from your IP address',
    'rotates daily',
    'Cloudflare Workers AI',
    'Cloudflare Web Analytics',
    'Cloudflare Turnstile',
    'for up to seven days',
  ])('privacy: %s', (words) => {
    render(<Documents asked="privacy" />)
    expect(article().textContent).toContain(words)
  })

  it('leads only to screens and parts that there are, or out to the web', () => {
    for (const doc of ALL) {
      render(<Documents asked={doc} />)
      expect(lostLinks(article()), doc).toEqual([])
      for (const { protocol, origin, href } of article().querySelectorAll('a')) {
        if (protocol === 'mailto:') expect(href).toBe('mailto:joy@airlens.cloud')
        else if (origin !== window.location.origin) expect(protocol).toBe('https:')
      }
      // The marks of a link that was not understood.
      expect(article().textContent).not.toMatch(/\]\(|\*\*/)
      cleanup()
    }
  })

  it.each(ALL)('leads there inside /next as long as this is, and elsewhere as ever: %s', (doc) => {
    window.history.replaceState(null, '', `/next/legal/${doc}`)
    render(<Documents asked={doc} />)
    const links = asWritten(document.body)
    expect(links.length).toBeGreaterThan(ALL.length)
    for (const to of links) {
      expect(to).toMatch(/^(\/next\/[a-z]|https:\/\/www\.cloudflare\.com\/|mailto:joy@)/)
    }
  })

  it('has a card for every model, in both languages', () => {
    render(<Documents asked="model-card" />)
    const read = () => [...article().querySelectorAll('section')].map((one) => one.textContent)
    const english = read()
    expect(note()).not.toContain('Korean')
    act(() => useLang.setState({ lang: 'ko' }))
    const korean = read()
    expect(english).toHaveLength(MODELS.length)
    expect(korean).toHaveLength(MODELS.length)
    for (const one of english) expect(one).not.toMatch(/[가-힣]/)
    for (const one of korean) expect(one).toMatch(/[가-힣]/)
    expect(korean[0]).toBe(
      '지도의 PM2.5모델미국 해양대기청(NOAA)이 돌리는 GEFS-Aerosols보이는 곳지도배운 것배운 것이 없습니다. 입자가 생겨 바람을 따라 옮겨 가고 내려앉는 과정을 물리로 계산합니다.틀리는 곳약 100km 칸에 값이 하나라서 도시와 그 둘레가 똑같아 보입니다.',
    )
  })

  it('has a day for the last change of each', () => {
    for (const doc of ALL) expect(Date.parse(DOCS[doc].changed), doc).toBeLessThan(Date.now() + 864e5)
  })
})
