import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * useReadAloud — reads one assistant answer with the browser's own voice
 * (Web Speech `speechSynthesis`). No server, key or cost: nothing leaves the
 * page except what the chosen voice itself does, and an on-device voice is
 * preferred so the answer text is not sent to a voice vendor when avoidable.
 *
 * One answer speaks at a time across every bubble: whoever pressed last owns
 * the voice. A cancelled utterance's late `end`/`error` callback (Chrome fires
 * it asynchronously after cancel()) must not reset the answer that took over,
 * so every callback checks it still owns the voice before clearing it.
 */

/** Hangul anywhere in the answer → Korean voice; otherwise English. */
export function speechLang(text: string): 'ko-KR' | 'en-US' {
  // Jamo, compatibility Jamo, syllables — escaped so the ranges stay readable.
  return /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(text) ? 'ko-KR' : 'en-US'
}

function getSynth(): SpeechSynthesis | null {
  if (typeof window === 'undefined') return null
  const synth = window.speechSynthesis as SpeechSynthesis | undefined
  if (!synth || typeof synth.speak !== 'function') return null
  if (typeof window.SpeechSynthesisUtterance !== 'function') return null
  return synth
}

/** An on-device voice for `lang`: exact match (en-US) first, then the same
 *  language in another region (en-GB). With none, this returns undefined and
 *  the browser uses its default voice for the language, which may be a
 *  network voice. */
function onDeviceVoice(synth: SpeechSynthesis, lang: string): SpeechSynthesisVoice | undefined {
  const local = synth.getVoices().filter((v) => v.localService)
  const norm = (l: string) => l.toLowerCase().replace('_', '-')
  const wanted = norm(lang)
  const primary = wanted.split('-')[0]
  return (
    local.find((v) => norm(v.lang) === wanted) ??
    local.find((v) => norm(v.lang) === primary || norm(v.lang).startsWith(`${primary}-`))
  )
}

let owner: SpeechSynthesisUtterance | null = null
const subscribers = new Set<() => void>()
function setOwner(next: SpeechSynthesisUtterance | null) {
  owner = next
  subscribers.forEach((notify) => notify())
}

export function useReadAloud(text: string) {
  const supported = getSynth() !== null
  const mine = useRef<SpeechSynthesisUtterance | null>(null)
  const [speaking, setSpeaking] = useState(false)

  useEffect(() => {
    const sync = () => setSpeaking(mine.current !== null && owner === mine.current)
    subscribers.add(sync)
    // Chrome loads its voice list lazily and returns [] until asked once, so
    // ask now: by the time the user presses, the on-device voice can be found.
    getSynth()?.getVoices()
    return () => {
      subscribers.delete(sync)
      // Closing the panel unmounts the bubble — stop the voice it started.
      if (mine.current !== null && owner === mine.current) {
        getSynth()?.cancel()
        setOwner(null)
      }
    }
  }, [])

  const toggle = useCallback(() => {
    const synth = getSynth()
    if (!synth) return
    if (mine.current !== null && owner === mine.current) {
      synth.cancel()
      setOwner(null)
      return
    }
    // Only cancel when something is playing — another answer, usually.
    if (synth.speaking || synth.pending) synth.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = speechLang(text)
    const voice = onDeviceVoice(synth, utterance.lang)
    if (voice) utterance.voice = voice
    const release = () => {
      if (owner === utterance) setOwner(null)
    }
    utterance.onend = release
    utterance.onerror = release
    mine.current = utterance
    setOwner(utterance)
    synth.speak(utterance)
  }, [text])

  return { supported, speaking, toggle }
}
