// AAA coverage for the Turnstile widget wiring (A-4):
// - mountTurnstileWidget renders once (idempotent), in interaction-only mode
// - getTurnstileToken() resolves with whatever the widget's callback reports
// - a widget error is waited out, since the widget tries again by itself, and
//   ends in null after 30s (never rejects — ensureSession() awaits this
//   directly and must not throw on a blocked script/ad-blocker)
// - resetTurnstileToken() arms a fresh promise so the NEXT getTurnstileToken()
//   call waits for a new solve rather than replaying the spent token
// - the widget's own expired-callback self-heals the same way
// - mount -> unmount -> remount into a fresh container against the REAL
//   module (no vi.mock) actually produces a working widget rather than
//   silently no-op'ing against stale module state (code review, PR #50 —
//   ChatPanel.test.tsx mocks this module and per-test beforeEach resets it,
//   so neither would have caught a bug that only shows up when state
//   survives across a mount -> unmount -> remount sequence within one
//   continuous module lifetime)
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  mountTurnstileWidget,
  getTurnstileToken,
  resetTurnstileToken,
  unmountTurnstileWidget,
  __resetTurnstileModuleStateForTests,
} from './turnstile'

const SITEKEY = 'sitekey-under-test'

interface FakeRenderOptions {
  callback?: (token: string) => void
  'error-callback'?: () => void
  'expired-callback'?: () => void
  'before-interactive-callback'?: () => void
  'after-interactive-callback'?: () => void
  size?: string
}

function installFakeTurnstile(): {
  render: ReturnType<typeof vi.fn>
  reset: ReturnType<typeof vi.fn>
  remove: ReturnType<typeof vi.fn>
  lastOptions: () => FakeRenderOptions
  optionsFor: (widgetId: string) => FakeRenderOptions
} {
  let lastOptions: FakeRenderOptions = {}
  const optionsById = new Map<string, FakeRenderOptions>()
  let nextId = 1
  const render = vi.fn((_container: HTMLElement, options: FakeRenderOptions) => {
    lastOptions = options
    const id = `widget-${nextId++}`
    optionsById.set(id, options)
    return id
  })
  const reset = vi.fn()
  const remove = vi.fn()
  window.turnstile = { render, reset, remove }
  return {
    render,
    reset,
    remove,
    lastOptions: () => lastOptions,
    optionsFor: (widgetId: string) => optionsById.get(widgetId) ?? {},
  }
}

beforeEach(() => {
  __resetTurnstileModuleStateForTests()
  delete window.turnstile
})

describe('mountTurnstileWidget', () => {
  it('renders the widget once with the sitekey and interaction-only appearance', async () => {
    // Arrange
    const fake = installFakeTurnstile()
    const container = document.createElement('div')
    // Act
    await mountTurnstileWidget(container, SITEKEY)
    // Assert
    expect(fake.render).toHaveBeenCalledTimes(1)
    expect(fake.render).toHaveBeenCalledWith(
      container,
      expect.objectContaining({ sitekey: SITEKEY, appearance: 'interaction-only' }),
    )
  })

  it('is idempotent — a second call while a widget is already mounted does not render again', async () => {
    // Arrange
    const fake = installFakeTurnstile()
    const container = document.createElement('div')
    await mountTurnstileWidget(container, SITEKEY)
    // Act
    await mountTurnstileWidget(container, SITEKEY)
    // Assert
    expect(fake.render).toHaveBeenCalledTimes(1)
  })
})

describe('getTurnstileToken', () => {
  it('returns null when no widget has been mounted', async () => {
    // Arrange / Act / Assert — no installFakeTurnstile(), no mount call
    expect(await getTurnstileToken()).toBeNull()
  })

  it('resolves with the token the widget callback reports', async () => {
    // Arrange
    const fake = installFakeTurnstile()
    await mountTurnstileWidget(document.createElement('div'), SITEKEY)
    // Act
    fake.lastOptions().callback?.('tok-solved-1')
    // Assert
    expect(await getTurnstileToken()).toBe('tok-solved-1')
  })

  it('resolves to null (never throws) when the widget reports nothing but errors', async () => {
    // Arrange
    vi.useFakeTimers()
    try {
      const fake = installFakeTurnstile()
      await mountTurnstileWidget(document.createElement('div'), SITEKEY)
      const pending = getTurnstileToken()
      // Act — it tries again every 8 seconds
      for (let tries = 0; tries < 4; tries++) {
        fake.lastOptions()['error-callback']!()
        await vi.advanceTimersByTimeAsync(8000)
      }
      // Assert — ensureSession() awaits this directly; a throw here would
      // crash the chat send instead of degrading gracefully.
      await expect(pending).resolves.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('waits on after an error, for the token of the next try', async () => {
    const fake = installFakeTurnstile()
    await mountTurnstileWidget(document.createElement('div'), SITEKEY)
    const before = getTurnstileToken()
    fake.lastOptions()['error-callback']!()
    const after = getTurnstileToken()
    fake.lastOptions().callback?.('tok-second-try')
    expect(await Promise.all([before, after])).toEqual(['tok-second-try', 'tok-second-try'])
  })
})

describe('a box to check', () => {
  it('is told of when it comes up and when it is over, to whoever wants to know', async () => {
    const fake = installFakeTurnstile()
    const onBox = vi.fn()
    await mountTurnstileWidget(document.createElement('div'), SITEKEY, onBox)
    expect(onBox).not.toHaveBeenCalled()
    fake.lastOptions()['before-interactive-callback']!()
    expect(onBox.mock.calls).toEqual([[true]])
    fake.lastOptions()['after-interactive-callback']!()
    expect(onBox.mock.calls).toEqual([[true], [false]])

    await mountTurnstileWidget(document.createElement('div'), SITEKEY)
    expect(() => {
      fake.lastOptions()['before-interactive-callback']!()
      fake.lastOptions()['after-interactive-callback']!()
    }).not.toThrow()
  })

  it.each([
    [299, 'compact'],
    [300, 'normal'],
  ])('fits into a container %i pixels wide', async (width, size) => {
    const fake = installFakeTurnstile()
    const container = document.createElement('div')
    vi.spyOn(container, 'clientWidth', 'get').mockReturnValue(width)
    await mountTurnstileWidget(container, SITEKEY)
    expect(fake.lastOptions().size).toBe(size)
  })
})

describe('the script', () => {
  it('is asked for again when it did not come', async () => {
    const asked = vi.spyOn(document.head, 'appendChild').mockImplementation((el) => el)
    const container = document.createElement('div')
    const first = mountTurnstileWidget(container, SITEKEY)
    ;(asked.mock.calls[0][0] as HTMLScriptElement).onerror!('offline')
    await expect(first).rejects.toThrow('failed to load')
    expect(await getTurnstileToken()).toBeNull()

    const second = mountTurnstileWidget(container, SITEKEY)
    expect(asked).toHaveBeenCalledTimes(2)
    const fake = installFakeTurnstile()
    ;(asked.mock.calls[1][0] as HTMLScriptElement).onload!(new Event('load'))
    await second
    fake.lastOptions().callback?.('tok-online-again')
    expect(await getTurnstileToken()).toBe('tok-online-again')
    asked.mockRestore()
  })
})

describe('resetTurnstileToken', () => {
  it('calls turnstile.reset on the mounted widget', async () => {
    // Arrange
    const fake = installFakeTurnstile()
    await mountTurnstileWidget(document.createElement('div'), SITEKEY)
    fake.lastOptions().callback?.('tok-spent')
    // Act
    resetTurnstileToken()
    // Assert
    expect(fake.reset).toHaveBeenCalledWith('widget-1')
  })

  it('arms a fresh promise so the next getTurnstileToken() waits for a new solve', async () => {
    // Arrange
    const fake = installFakeTurnstile()
    await mountTurnstileWidget(document.createElement('div'), SITEKEY)
    fake.lastOptions().callback?.('tok-spent')
    expect(await getTurnstileToken()).toBe('tok-spent')
    // Act
    resetTurnstileToken()
    // The container widget itself would call the SAME callback reference
    // again once it re-solves — simulate that here.
    fake.lastOptions().callback?.('tok-fresh')
    // Assert
    expect(await getTurnstileToken()).toBe('tok-fresh')
  })

  it('is a no-op when no widget has been mounted', () => {
    // Arrange
    const fake = installFakeTurnstile()
    // Act / Assert — must not throw
    expect(() => resetTurnstileToken()).not.toThrow()
    expect(fake.reset).not.toHaveBeenCalled()
  })
})

describe('expired-callback self-heal', () => {
  it('resets the widget itself when the solved token expires unused', async () => {
    // Arrange
    const fake = installFakeTurnstile()
    await mountTurnstileWidget(document.createElement('div'), SITEKEY)
    // Act
    fake.lastOptions()['expired-callback']?.()
    // Assert
    expect(fake.reset).toHaveBeenCalledWith('widget-1')
  })
})

describe('mount -> unmount -> remount (PR #50 HIGH — reopening the chat panel)', () => {
  // No vi.mock('./turnstile') anywhere in this file — these run against the
  // real module, across a single continuous lifetime, which is exactly what
  // a mocked-module test or a per-test-reset test cannot exercise.

  it('unmountTurnstileWidget() removes the widget and clears the token, so remounting into a new container renders a fresh working widget', async () => {
    // Arrange — mount into container A (ChatPanel opens) and solve a token
    const fake = installFakeTurnstile()
    const containerA = document.createElement('div')
    await mountTurnstileWidget(containerA, SITEKEY)
    fake.optionsFor('widget-1').callback?.('tok-from-a')
    expect(await getTurnstileToken()).toBe('tok-from-a')

    // Act — ChatFAB closes: ChatPanel unmounts (its cleanup calls this),
    // destroying containerA's DOM node; it later reopens with a brand new
    // container element (containerB !== containerA — React remounts fresh).
    unmountTurnstileWidget()
    const containerB = document.createElement('div')
    await mountTurnstileWidget(containerB, SITEKEY)

    // Assert — the stale widget was torn down and a real second widget was
    // rendered into the new container (not a silent no-op against dead
    // state), and it actually solves a fresh, independent token.
    expect(fake.remove).toHaveBeenCalledWith('widget-1')
    expect(fake.render).toHaveBeenCalledTimes(2)
    expect(fake.render).toHaveBeenNthCalledWith(2, containerB, expect.objectContaining({ sitekey: SITEKEY }))
    fake.optionsFor('widget-2').callback?.('tok-from-b')
    expect(await getTurnstileToken()).toBe('tok-from-b')
  })

  it('self-heals when mountTurnstileWidget() is called again with a different container WITHOUT an explicit unmount in between', async () => {
    // Arrange — mount into container A, no unmount() call this time: this
    // simulates any consumer of the module (present or future) that skips
    // cleanup — the self-heal in mountTurnstileWidget() itself is the
    // second, independent layer of the PR #50 fix.
    const fake = installFakeTurnstile()
    const containerA = document.createElement('div')
    await mountTurnstileWidget(containerA, SITEKEY)

    // Act — mount into a different container without unmounting first
    const containerB = document.createElement('div')
    await mountTurnstileWidget(containerB, SITEKEY)

    // Assert — the stale widget bound to the now-orphaned containerA was
    // torn down, and a fresh widget was actually rendered into containerB.
    expect(fake.remove).toHaveBeenCalledWith('widget-1')
    expect(fake.render).toHaveBeenCalledTimes(2)
    expect(fake.render).toHaveBeenNthCalledWith(2, containerB, expect.objectContaining({ sitekey: SITEKEY }))
    fake.optionsFor('widget-2').callback?.('tok-from-b')
    expect(await getTurnstileToken()).toBe('tok-from-b')
  })

  it('remains idempotent for the SAME container across repeated calls (unaffected by the self-heal change)', async () => {
    // Arrange
    const fake = installFakeTurnstile()
    const container = document.createElement('div')
    await mountTurnstileWidget(container, SITEKEY)
    // Act
    await mountTurnstileWidget(container, SITEKEY)
    await mountTurnstileWidget(container, SITEKEY)
    // Assert — still exactly one render, no spurious remove/re-render churn
    expect(fake.render).toHaveBeenCalledTimes(1)
    expect(fake.remove).not.toHaveBeenCalled()
  })
})

describe('StrictMode mount -> cleanup -> mount race (sec-review-50 HIGH)', () => {
  // React StrictMode (dev only) double-invokes an effect synchronously:
  // mount -> cleanup -> mount, all within one tick, before either
  // mountTurnstileWidget() call's `await loadScript()` has resolved. These
  // tests reproduce that ordering directly (no React needed) against the
  // real module's generation counter.

  it('collapses a mount -> unmount -> remount double-invoke into exactly one rendered widget', async () => {
    // Arrange
    const fake = installFakeTurnstile()
    const container = document.createElement('div')
    // Act — fire all three calls synchronously, matching how React invokes
    // effect -> cleanup -> effect within one tick, THEN let the suspended
    // loadScript() awaits resolve.
    const firstMount = mountTurnstileWidget(container, SITEKEY)
    unmountTurnstileWidget()
    const secondMount = mountTurnstileWidget(container, SITEKEY)
    await Promise.all([firstMount, secondMount])
    // Assert — the superseded first call bailed before rendering; only the
    // second, still-current call actually created a widget.
    expect(fake.render).toHaveBeenCalledTimes(1)
    fake.lastOptions().callback?.('tok-after-race')
    expect(await getTurnstileToken()).toBe('tok-after-race')
  })

  it('never renders when mount is immediately followed by unmount with no remount after it', async () => {
    // Arrange — this is the case an earlier version of the fix (bumping
    // `generation` only inside teardown()'s `if (widgetId !== null)` guard)
    // would have missed: the in-flight mount hasn't set widgetId yet, so a
    // conditional bump wouldn't invalidate it, and it would render into a
    // container React already tore down with nothing left to clean it up.
    const fake = installFakeTurnstile()
    const container = document.createElement('div')
    // Act
    const mount = mountTurnstileWidget(container, SITEKEY)
    unmountTurnstileWidget()
    await mount
    // Assert
    expect(fake.render).not.toHaveBeenCalled()
    expect(await getTurnstileToken()).toBeNull()
  })
})

describe('getTurnstileToken degrade-after-timeout (sec-review-50 LOW)', () => {
  it('resolves to null after 30s if the widget never solves, rather than hanging the caller indefinitely', async () => {
    // Arrange — a real interactive-challenge promotion nobody has clicked
    // through yet; the widget's callback is deliberately never invoked.
    vi.useFakeTimers()
    try {
      installFakeTurnstile()
      await mountTurnstileWidget(document.createElement('div'), SITEKEY)
      // Act
      const pending = getTurnstileToken()
      await vi.advanceTimersByTimeAsync(30_000)
      // Assert — degrades through the same null contract as a blocked
      // script or a widget error; does not throw, does not hang.
      await expect(pending).resolves.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('still resolves with the real token if the widget solves before the timeout', async () => {
    // Arrange
    vi.useFakeTimers()
    try {
      const fake = installFakeTurnstile()
      await mountTurnstileWidget(document.createElement('div'), SITEKEY)
      const pending = getTurnstileToken()
      // Act — it took 13s once in an everyday browser, and more than 25 another time
      await vi.advanceTimersByTimeAsync(29_000)
      fake.lastOptions().callback?.('tok-solved-in-time')
      // Assert
      await expect(pending).resolves.toBe('tok-solved-in-time')
    } finally {
      vi.useRealTimers()
    }
  })
})
