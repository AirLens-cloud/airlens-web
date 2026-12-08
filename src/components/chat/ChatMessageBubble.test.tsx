import { StrictMode } from 'react'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, cleanup, fireEvent, act } from '@testing-library/react'
import ChatMessageBubble from './ChatMessageBubble'
import type { ChatMessage } from '../../types/chat'

afterEach(() => cleanup())

function assistant(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return { role: 'assistant', content: 'PM2.5 is measured in µg/m³.', timestamp: 0, ...overrides }
}

describe('ChatMessageBubble', () => {
  it('renders no DQSS badge on an assistant answer', () => {
    // A document-grounded answer has no data-quality grade — there is no
    // sensor reading behind it to score. The ported bubble hardcoded
    // `dqss="unknown"`, which rendered a "—" pill and announced "DQSS — —
    // Unknown" (role="status", DqssBadge.tsx:66-69) on every single answer:
    // a quality claim about a quantity that does not exist here.
    // Spec: page-specs/ask-assistant.md §11-6.
    // Arrange / Act
    const { container } = render(<ChatMessageBubble message={assistant()} />)
    // Assert
    expect(container.querySelector('.dqss-badge')).toBeNull()
    expect(container.querySelector('[data-dqss]')).toBeNull()
  })

  it('still renders the assistant header and body around the removed badge', () => {
    // Guard against "fixing" the badge by deleting the header with it.
    // Arrange / Act
    const { container, getByText } = render(<ChatMessageBubble message={assistant()} />)
    // Assert
    expect(container.querySelector('.msg-asst-head')).not.toBeNull()
    expect(getByText('Field Assistant')).not.toBeNull()
    expect(getByText('PM2.5 is measured in µg/m³.')).not.toBeNull()
  })

  it('renders citations when the answer carries them', () => {
    // Arrange
    const message = assistant({
      citations: [
        { source_title: 'Methodology', source_url: 'https://example.test/m', relevance: 0.8 },
      ],
    })
    // Act
    const { container } = render(<ChatMessageBubble message={message} />)
    // Assert
    expect(container.querySelectorAll('.msg-cites li, .msg-cites > *').length).toBeGreaterThan(0)
  })

  it('renders a user turn without the assistant chrome', () => {
    // Arrange / Act
    const { container, getByText } = render(
      <ChatMessageBubble message={{ role: 'user', content: 'what is pm2.5?', timestamp: 0 }} />,
    )
    // Assert
    expect(getByText('YOU')).not.toBeNull()
    expect(container.querySelector('.msg-asst-head')).toBeNull()
    expect(container.querySelector('.dqss-badge')).toBeNull()
  })
})

// ── Read aloud (browser speechSynthesis) ─────────────────────────────────
// jsdom ships no speechSynthesis, so each test installs a fake one. The fake
// fires `end` on the previous utterance asynchronously when cancel() runs,
// like Chrome does, so a stale callback has to be ignored, not trusted.

interface FakeUtterance {
  text: string
  lang: string
  voice: SpeechSynthesisVoice | null
  onend: (() => void) | null
  onerror: (() => void) | null
}

function installSpeech(voices: Partial<SpeechSynthesisVoice>[] = []) {
  const spoken: FakeUtterance[] = []
  let active: FakeUtterance | null = null
  const synth = {
    speak: vi.fn((u: FakeUtterance) => {
      spoken.push(u)
      active = u
    }),
    cancel: vi.fn(() => {
      const prev = active
      active = null
      if (prev) queueMicrotask(() => prev.onerror?.())
    }),
    getVoices: vi.fn(() => voices as SpeechSynthesisVoice[]),
    get speaking() {
      return active !== null
    },
    pending: false,
  }
  class Utterance implements FakeUtterance {
    lang = ''
    voice: SpeechSynthesisVoice | null = null
    onend: (() => void) | null = null
    onerror: (() => void) | null = null
    text: string
    constructor(text: string) {
      this.text = text
    }
  }
  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  const finish = () => {
    const prev = active
    active = null
    prev?.onend?.()
  }
  return { synth, spoken, finish }
}

describe('ChatMessageBubble — read aloud', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('shows no read-aloud button when the browser has no speechSynthesis', () => {
    // Arrange / Act — jsdom default: no speechSynthesis global.
    const { queryByRole } = render(<ChatMessageBubble message={assistant()} />)
    // Assert
    expect(queryByRole('button', { name: /read aloud/i })).toBeNull()
  })

  it('hides the button while the answer is still streaming', () => {
    // Arrange
    installSpeech()
    // Act
    const { queryByRole } = render(<ChatMessageBubble message={assistant()} streaming />)
    // Assert
    expect(queryByRole('button', { name: /read aloud/i })).toBeNull()
  })

  it('never offers read aloud on the user turn', () => {
    // Arrange
    installSpeech()
    // Act
    const { queryByRole } = render(
      <ChatMessageBubble message={{ role: 'user', content: '오늘 미세먼지 어때?', timestamp: 0 }} />,
    )
    // Assert
    expect(queryByRole('button')).toBeNull()
  })

  it('reads a Korean answer with ko-KR and prefers an on-device voice', () => {
    // Arrange
    const onDevice = { lang: 'ko-KR', localService: true, name: 'Yuna' }
    const { synth, spoken } = installSpeech([
      { lang: 'ko-KR', localService: false, name: 'Google 한국의' },
      onDevice,
    ])
    const { getByRole } = render(
      <ChatMessageBubble message={assistant({ content: '오늘 서울 PM2.5는 나쁨이에요.' })} />,
    )
    // Act
    fireEvent.click(getByRole('button', { name: 'Read aloud' }))
    // Assert
    expect(synth.speak).toHaveBeenCalledTimes(1)
    expect(spoken[0].text).toBe('오늘 서울 PM2.5는 나쁨이에요.')
    expect(spoken[0].lang).toBe('ko-KR')
    expect(spoken[0].voice).toBe(onDevice)
    expect(getByRole('button', { name: 'Stop reading' })).not.toBeNull()
  })

  it('reads an English answer with en-US, picking the exact-region on-device voice', () => {
    // Arrange
    const us = { lang: 'en-US', localService: true, name: 'Samantha' }
    const { spoken } = installSpeech([{ lang: 'en-GB', localService: true, name: 'Daniel' }, us])
    const { getByRole } = render(<ChatMessageBubble message={assistant()} />)
    // Act
    fireEvent.click(getByRole('button', { name: 'Read aloud' }))
    // Assert
    expect(spoken[0].lang).toBe('en-US')
    expect(spoken[0].voice).toBe(us)
  })

  it('keeps a hyphenated English answer in en-US', () => {
    // Arrange
    const { spoken } = installSpeech()
    const { getByRole } = render(
      <ChatMessageBubble message={assistant({ content: 'An on-device voice reads this.' })} />,
    )
    // Act
    fireEvent.click(getByRole('button', { name: 'Read aloud' }))
    // Assert
    expect(spoken[0].lang).toBe('en-US')
  })

  it('does not take a voice whose language only shares the first letters (kok-IN for ko-KR)', () => {
    // Arrange
    const { spoken } = installSpeech([{ lang: 'kok-IN', localService: true, name: 'Konkani' }])
    const { getByRole } = render(
      <ChatMessageBubble message={assistant({ content: '오늘은 맑아요.' })} />,
    )
    // Act
    fireEvent.click(getByRole('button', { name: 'Read aloud' }))
    // Assert
    expect(spoken[0].voice).toBeNull()
  })

  it('shows no button when speechSynthesis exists as a property but is undefined', () => {
    // Arrange
    installSpeech()
    vi.stubGlobal('speechSynthesis', undefined)
    // Act
    const { queryByRole } = render(<ChatMessageBubble message={assistant()} />)
    // Assert
    expect(queryByRole('button', { name: /read aloud/i })).toBeNull()
  })

  it('asks for the voice list on mount so the first press can find an on-device voice', () => {
    // Arrange
    const { synth } = installSpeech()
    // Act
    render(<ChatMessageBubble message={assistant()} />)
    // Assert — before any press
    expect(synth.getVoices).toHaveBeenCalled()
  })

  it('still reads, in the right language, when the browser lists no voices yet', () => {
    // Arrange
    const { synth, spoken } = installSpeech([])
    const { getByRole } = render(
      <ChatMessageBubble message={assistant({ content: '환기는 오후로 미루세요.' })} />,
    )
    // Act
    fireEvent.click(getByRole('button', { name: 'Read aloud' }))
    // Assert — nothing was playing, so there was nothing to cancel
    expect(synth.cancel).not.toHaveBeenCalled()
    expect(spoken[0].lang).toBe('ko-KR')
    expect(spoken[0].voice).toBeNull()
  })

  it('works under StrictMode double effects', () => {
    // Arrange
    const { finish } = installSpeech()
    const { getByRole } = render(
      <StrictMode>
        <ChatMessageBubble message={assistant()} />
      </StrictMode>,
    )
    // Act
    fireEvent.click(getByRole('button', { name: 'Read aloud' }))
    // Assert
    expect(getByRole('button', { name: 'Stop reading' }).textContent).toBe('Stop')
    act(() => finish())
    expect(getByRole('button', { name: 'Read aloud' })).not.toBeNull()
  })

  it('stops on the second press and returns to the idle label', async () => {
    // Arrange
    const { synth } = installSpeech()
    const { getByRole } = render(<ChatMessageBubble message={assistant()} />)
    fireEvent.click(getByRole('button', { name: 'Read aloud' }))
    // Act
    fireEvent.click(getByRole('button', { name: 'Stop reading' }))
    await act(async () => {})
    // Assert
    expect(synth.cancel).toHaveBeenCalled()
    expect(synth.speak).toHaveBeenCalledTimes(1)
    expect(getByRole('button', { name: 'Read aloud' })).not.toBeNull()
  })

  it('returns to idle when the voice finishes on its own', () => {
    // Arrange
    const { finish } = installSpeech()
    const { getByRole } = render(<ChatMessageBubble message={assistant()} />)
    fireEvent.click(getByRole('button', { name: 'Read aloud' }))
    // Act
    act(() => finish())
    // Assert
    expect(getByRole('button', { name: 'Read aloud' })).not.toBeNull()
  })

  it('starting another answer stops the first one, and its late callback does not reset the second', async () => {
    // Arrange
    installSpeech()
    const { getAllByRole } = render(
      <>
        <ChatMessageBubble message={assistant({ content: 'First answer.' })} />
        <ChatMessageBubble message={assistant({ content: 'Second answer.' })} />
      </>,
    )
    const [first, second] = getAllByRole('button', { name: 'Read aloud' })
    fireEvent.click(first)
    // Act
    fireEvent.click(second)
    await act(async () => {}) // let the cancelled utterance's late onerror run
    // Assert
    const buttons = getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(['Read aloud', 'Stop'])
  })

  it('stops reading when the bubble unmounts (chat panel closed)', () => {
    // Arrange
    const { synth } = installSpeech()
    const { getByRole, unmount } = render(<ChatMessageBubble message={assistant()} />)
    fireEvent.click(getByRole('button', { name: 'Read aloud' }))
    synth.cancel.mockClear()
    // Act
    unmount()
    // Assert
    expect(synth.cancel).toHaveBeenCalledTimes(1)
  })
})
