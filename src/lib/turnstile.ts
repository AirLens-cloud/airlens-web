/**
 * Turnstile widget wiring for the Field Assistant's session exchange
 * (A-4). `workers/assistant/src/session.ts`'s `verifyTurnstile()` requires a
 * `turnstileToken` once `TURNSTILE_SECRET` is set (production) — without one
 * `POST /api/session` 401s with `turnstile_failed`, which is exactly what
 * was happening before this file existed (`src/api/assistant.ts` sent `{}`).
 *
 * Managed widget, `appearance: 'interaction-only'`: invisible by default,
 * only rendering a checkbox if Cloudflare judges the visitor suspicious —
 * this module renders it once when ChatPanel mounts (the new methods screen
 * waits for the first question: src/next/methods/useAnswers.ts), solving happens in the
 * background (default `execution: 'render'`), and `getTurnstileToken()` is
 * what `ensureSession()` awaits before calling `/api/session`.
 *
 * Turnstile tokens are single-use: `resetTurnstileToken()` must be called
 * after a token is spent so the widget starts solving a fresh one before
 * the next session exchange needs it.
 *
 * ChatPanel fully unmounts when the FAB closes (ChatFAB gates its children
 * on `isOpen`), which destroys the container `<div>` a widget was rendered
 * into — but `widgetId`/`tokenPromise` here are module-level state that
 * outlives that unmount. Two defenses against the resulting "reopen the
 * chat, widget is dead" failure mode (code review, PR #50):
 *   1. `unmountTurnstileWidget()` — call from ChatPanel's unmount cleanup to
 *      tear the widget down and clear this module's state immediately.
 *   2. `mountTurnstileWidget()` also compares the incoming container against
 *      the one it last rendered into, and self-heals (removes the stale
 *      widget, mounts fresh) if they differ — so a caller that skips (1), or
 *      any other consumer of this module, still can't get stuck reusing a
 *      widget bound to a container that's no longer in the document.
 *
 * A third, independent race (security review, PR #50): React StrictMode
 * double-invokes an effect as mount -> cleanup -> mount within one
 * synchronous tick (dev only). Two `mountTurnstileWidget()` calls for the
 * same container can then both be mid-`await loadScript()` at once —
 * without tracking which is still wanted, BOTH would go on to call
 * `render()`, leaving one widget an orphan the module's single `widgetId`
 * no longer points at (or, if the surviving call is actually an unmount
 * with no remount after it, a widget rendered into a container React has
 * already torn down, with no cleanup ever coming to remove it). A
 * `generation` counter — bumped unconditionally by every `teardown()` and
 * by every `mountTurnstileWidget()` call — lets each in-flight call check,
 * right after its own await, whether something else has superseded it; if
 * so it bails before ever calling `render()`.
 */

interface TurnstileRenderOptions {
  sitekey: string
  appearance?: 'always' | 'execute' | 'interaction-only'
  callback?: (token: string) => void
  'error-callback'?: () => void
  'expired-callback'?: () => void
  'before-interactive-callback'?: () => void
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string
  reset: (widgetId?: string) => void
  remove: (widgetId?: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js'

let scriptPromise: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (typeof document === 'undefined') return Promise.reject(new Error('no document'))
  if (window.turnstile) return Promise.resolve()
  if (scriptPromise) return scriptPromise
  scriptPromise = new Promise((resolve, reject) => {
    const el = document.createElement('script')
    el.src = SCRIPT_SRC
    el.async = true
    el.defer = true
    el.onload = () => resolve()
    el.onerror = () => {
      // Not kept: the visitor may have been offline, and a later mount tries again.
      scriptPromise = null
      reject(new Error('Turnstile script failed to load'))
    }
    document.head.appendChild(el)
  })
  return scriptPromise
}

let widgetId: string | null = null
let mountedContainer: HTMLElement | null = null
let tokenPromise: Promise<string> | null = null
let resolveToken: ((token: string) => void) | null = null
let rejectToken: ((err: Error) => void) | null = null

// Bumped by every teardown() and every mountTurnstileWidget() call — see the
// file header's third race. Unconditional (not gated on widgetId) so a
// mount that's still awaiting loadScript() when a teardown fires is always
// invalidated, even if that teardown had nothing yet to remove.
let generation = 0

function armTokenPromise(): void {
  tokenPromise = new Promise((resolve, reject) => {
    resolveToken = resolve
    rejectToken = reject
  })
}

/** Tears down the current widget (if any) without touching whether a new
 *  one gets mounted — shared by unmountTurnstileWidget() and the
 *  stale-container self-heal in mountTurnstileWidget() below. */
function teardown(): void {
  generation++
  if (widgetId !== null) window.turnstile?.remove(widgetId)
  widgetId = null
  mountedContainer = null
  tokenPromise = null
  resolveToken = null
  rejectToken = null
}

/**
 * Renders the widget into `container` and starts it solving. Idempotent for
 * the SAME container (e.g. a StrictMode double-effect) — a no-op rather
 * than a second widget instance. A DIFFERENT container (ChatPanel remounted
 * after the FAB closed and reopened, without its unmount cleanup having run)
 * tears down the stale widget first rather than silently no-op'ing against
 * a container that's no longer in the document — see the file header.
 */
export async function mountTurnstileWidget(container: HTMLElement, sitekey: string): Promise<void> {
  if (widgetId !== null && mountedContainer === container) return
  if (widgetId !== null) teardown()
  // Snapshot AFTER any self-heal teardown() above (which already bumped
  // generation once) so this call's own identity reflects the state it's
  // actually mounting into — then re-check against the live counter once
  // the await below returns, in case a cleanup or a newer mount call ran
  // while this one was suspended (see the file header's third race).
  const myGeneration = ++generation
  await loadScript()
  if (myGeneration !== generation) return
  if (!window.turnstile) throw new Error('Turnstile unavailable')
  armTokenPromise()
  mountedContainer = container
  widgetId = window.turnstile.render(container, {
    sitekey,
    appearance: 'interaction-only',
    callback: (token) => {
      resolveToken?.(token)
      // The widget tries again by itself after an error. By then the promise above has
      // failed, and this token would be lost until the next page load.
      tokenPromise = Promise.resolve(token)
    },
    'error-callback': () => rejectToken?.(new Error('Turnstile verification failed')),
    'expired-callback': () => {
      // The solved token expired before ensureSession() consumed it — start
      // solving a fresh one rather than leaving every future call rejecting
      // against a promise that already settled.
      if (widgetId !== null) {
        armTokenPromise()
        window.turnstile?.reset(widgetId)
      }
    },
    // A box to tick is about to show. The visitor may have scrolled past its place, and
    // styles can give it room of its own: until now there was nothing to see.
    'before-interactive-callback': () => {
      container.dataset.interactive = ''
      container.scrollIntoView({ block: 'nearest' })
    },
  })
}

// A managed widget promoted to an interactive challenge (rare — appearance:
// 'interaction-only' only shows it when Cloudflare judges the visitor
// suspicious) waits on a real person clicking a checkbox. Without a bound,
// getTurnstileToken() would await that indefinitely, and ensureSession()'s
// own AbortSignal.timeout only covers the /api/session fetch AFTER this —
// so the chat's send button could stay disabled forever (security review,
// PR #50 LOW). This degrades through the exact same `null` contract as a
// blocked script or a widget error: the worker decides what a missing
// token means, this module doesn't need to.
// On December 25, 2026 the check itself took 3, 6, 10 and 13 seconds in an everyday
// browser, and once more than 25: with the 10 seconds that this used to be, a question
// was lost now and then for nothing.
const TOKEN_WAIT_TIMEOUT_MS = 30_000

/**
 * Resolves with the current verification token, or `null` if the widget
 * never mounted (script blocked, ad-blocker), errored, or hasn't solved
 * within `TOKEN_WAIT_TIMEOUT_MS`. `null` is not an error state for the
 * caller: `verifyTurnstile()` treats a missing token as a real 401 in
 * production and a no-op pass in local dev (`TURNSTILE_SECRET` unset) —
 * this module has no way to know which, and doesn't need to.
 *
 * A timeout here does NOT reset the widget — `tokenPromise` is left running
 * in the background so a solve that completes after this call gave up is
 * still available (unspent) to the next getTurnstileToken() call.
 */
export async function getTurnstileToken(): Promise<string | null> {
  if (!tokenPromise) return null
  try {
    return await Promise.race([
      tokenPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), TOKEN_WAIT_TIMEOUT_MS)),
    ])
  } catch {
    return null
  }
}

/** Call once a token has been spent on a `/api/session` call — Turnstile
 *  tokens are single-use, so the widget must start solving a new one. */
export function resetTurnstileToken(): void {
  if (widgetId === null || !window.turnstile) return
  armTokenPromise()
  window.turnstile.reset(widgetId)
}

/**
 * Removes the mounted widget and clears all module state. Call this from
 * ChatPanel's unmount cleanup (the panel fully unmounts when the FAB
 * closes) — without it, `widgetId` survives pointing at a widget whose
 * container DOM node is gone, and `mountTurnstileWidget()`'s own
 * stale-container self-heal only catches this on the NEXT mount rather than
 * cleaning up the orphaned widget the moment it's actually orphaned.
 */
export function unmountTurnstileWidget(): void {
  teardown()
}

/** Test-only: drops all module state so each test starts from a clean slate. */
export function __resetTurnstileModuleStateForTests(): void {
  teardown()
  scriptPromise = null
}
