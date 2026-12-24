/** Lower-case with accents dropped, so "sao paulo" finds "São Paulo". Put back
 * together at the end: with Korean syllables left in pieces, "서" would also
 * start "성도" and take Enter to Chengdu instead of Seoul. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLowerCase()
}

/** Whether a text has every word of the query, in any order. */
export function hasWords(text: string, query: string): boolean {
  const folded = fold(text)
  return fold(query)
    .split(/\s+/)
    .every((word) => folded.includes(word))
}
