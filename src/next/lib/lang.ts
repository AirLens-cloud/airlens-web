/**
 * Language of the redesigned screens: English first, Korean beside it.
 *
 * The address decides (`?lang=ko`, so a link copied from a Korean page opens in
 * Korean), then the last choice made in this browser, then English.
 */
import { create } from 'zustand'

export type Lang = 'en' | 'ko'

const STORAGE_KEY = 'airlens-lang'

const asLang = (value: string | null): Lang | null =>
  value === 'en' || value === 'ko' ? value : null

function stored(): Lang | null {
  try {
    return asLang(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
}

function store(lang: Lang): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // Storage blocked: the choice lasts until this page is left.
  }
}

/** Tells the browser and screen readers, and keeps the address shareable. */
function announce(lang: Lang): void {
  document.documentElement.lang = lang
  const url = new URL(window.location.href)
  if (lang === 'ko') url.searchParams.set('lang', lang)
  else url.searchParams.delete('lang')
  if (url.href !== window.location.href) window.history.replaceState(null, '', url)
}

interface LangState {
  lang: Lang
  choose: (lang: Lang) => void
}

export const useLang = create<LangState>((set) => ({
  lang: 'en',
  choose: (lang) => {
    store(lang)
    announce(lang)
    set({ lang })
  },
}))

/** Run once, before the first render. */
export function startLang(): void {
  const asked = asLang(new URLSearchParams(window.location.search).get('lang'))
  if (asked) return useLang.getState().choose(asked)
  const lang = stored() ?? 'en'
  announce(lang)
  useLang.setState({ lang })
}

/** `t(English, Korean)` — picks the text for the language in use. */
export function useT(): <Text>(en: Text, ko: Text) => Text {
  const lang = useLang((s) => s.lang)
  return (en, ko) => (lang === 'ko' ? ko : en)
}
