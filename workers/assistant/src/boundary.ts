// boundary.ts — keeps the sections of the prompt closed to texts from outside.
//
// prompts.ts, rag.ts and liveData.ts each put text that this worker did not
// write between tags. A literal `</user_query>` in it would close the section
// early, and a `<platform_context>` would open one that the model is told to
// believe over the others.

const TAG_NAMES = [
  'security_rules',
  'platform_context',
  'response_format',
  'causal_reasoning',
  'data_interpretation',
  'retrieved_context',
  'structured_context',
  'user_query',
];

/** Also with a space or an attribute in it: a model reads `</user_query >` all the same. */
const TAG = new RegExp(`<\\s*/?\\s*(?:${TAG_NAMES.join('|')})\\b[^<>]*>`, 'gi');

export function neutralizeBoundaryTags(text: string): string {
  return text.replace(TAG, (tag) => `[${tag.slice(1, -1)}]`);
}
