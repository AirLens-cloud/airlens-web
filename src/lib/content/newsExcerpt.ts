/**
 * The words a news page shows under a headline. Nothing in the pipeline
 * summarizes: `summary_en` is the first 200 characters of the outlet's own feed
 * text (`collect_news.py` in airlens-data), cut wherever they end. The ellipsis
 * marks that cut, and half a word before it goes.
 */
export function newsExcerpt(
  en: string | null | undefined,
  ko: string | null | undefined,
  full: string | null | undefined,
): string | null {
  const text = en ?? ko ?? full ?? null
  if (text === null || !full) return text
  const isCut = full.length > text.length && full.startsWith(text)
  if (!isCut) return text
  // Its last word is all there if only punctuation follows, up to a space. "3" of "3.5" and
  // "40" of "40%" or "40°" are not.
  const isWhole = /^[^\p{L}\p{N}\p{S}%]*(\s|$)/u.test(full.slice(text.length))
  return `${(isWhole ? text : text.replace(/\s\S+$/, '')).trimEnd()}…`
}
