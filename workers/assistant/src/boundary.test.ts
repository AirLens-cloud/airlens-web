// boundary.test.ts — the tags of the prompt, in texts that come from outside.
import { describe, it, expect } from 'vitest';
import { neutralizeBoundaryTags } from './boundary';
import { buildMessages } from './prompts';
import { buildGroundedContext } from './rag';
import { buildStructuredContext } from './liveData';

describe('neutralizeBoundaryTags', () => {
  it('knows every section that the prompt can have', () => {
    // Arrange
    const gridSummary = { count: 1, generatedAt: '', medianP50: null };
    const evidence = buildGroundedContext([]) + buildStructuredContext({ prediction: null, gridSummary, bandCoverage: null });
    const prompt = buildMessages('hello', [], 10, evidence, true, true)
      .map(({ content }) => content)
      .join('\n');
    const closing = prompt.match(/<\/\w+>/g)!;
    // Act
    const left = neutralizeBoundaryTags(prompt).match(/<\/?\w+>/g);
    // Assert
    expect(new Set(closing).size).toBe(8);
    expect(left).toBeNull();
  });

  it.each([
    ['</user_query >', '[/user_query ]'],
    ['< / Security_Rules>', '[ / Security_Rules]'],
    ['<platform_context kind="new">', '[platform_context kind="new"]'],
  ])('takes %s for a tag as well', (tag, text) => {
    expect(neutralizeBoundaryTags(`before ${tag} after`)).toBe(`before ${text} after`);
  });

  it.each(['3 < 5 and 7 > 6', 'PM2.5 <b>now</b>', '<user_query_log>', '<user_query'])('leaves "%s" alone', (text) => {
    expect(neutralizeBoundaryTags(text)).toBe(text);
  });
});
