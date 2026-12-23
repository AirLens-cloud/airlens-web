/**
 * Who a post is by, in words a reader understands. The feed signs automated
 * posts with the pipeline's internal name, which means nothing to a visitor and
 * hides that no person wrote the text.
 */

/** Names the automated writers sign with in `blog-data/posts.json`. */
const AI_WRITERS: ReadonlySet<string> = new Set(['hermes', 'airlens-writer'])

export function isAiWriter(writtenBy: string | null | undefined): boolean {
  return AI_WRITERS.has(writtenBy?.trim().toLowerCase() ?? '')
}

/** "Written by AI", the writer's name, or null when the feed names nobody. */
export function blogByline(writtenBy: string | null | undefined): string | null {
  if (isAiWriter(writtenBy)) return 'Written by AI'
  return writtenBy?.trim() || null
}
