// Unit tests for the A/B generator's pure logic. These run with NO credentials
// — the network path is covered by model-ab.eval.test.ts, which skips unless
// the Workers AI env is set.
import { describe, it, expect, vi } from 'vitest';
import {
  parseWranglerVars,
  wranglerVars,
  buildEvalMessages,
  extractAnswer,
  generateAnswer,
  retryDelayMs,
  GENERATE_ATTEMPTS,
} from './generate';
import { CASES } from './cases';

const TOML = `
[vars]
CHAT_MODEL = "@cf/google/gemma-4-26b-a4b-it"
MAX_TOKENS = "1024"
TEMPERATURE = "0.3"
MAX_HISTORY_TURNS = "10"
REASONING_EFFORT = "low"
ENABLE_THINKING = "false"
`;

describe('parseWranglerVars', () => {
  it('reads the production generation settings', () => {
    // Arrange / Act
    const vars = parseWranglerVars(TOML);
    // Assert
    expect(vars).toEqual({
      chatModel: '@cf/google/gemma-4-26b-a4b-it',
      maxTokens: 1024,
      temperature: 0.3,
      maxHistoryTurns: 10,
      reasoningEffort: 'low',
      enableThinking: false,
    });
  });

  it('turns thinking on only for the exact string "true"', () => {
    const withValue = (value: string) => parseWranglerVars(TOML.replace('ENABLE_THINKING = "false"', `ENABLE_THINKING = "${value}"`));
    expect(withValue('true').enableThinking).toBe(true);
    expect(withValue('TRUE').enableThinking).toBe(false);
  });

  it('throws when ENABLE_THINKING is absent', () => {
    const missing = TOML.replace(/^ENABLE_THINKING.*$/m, '');
    expect(() => parseWranglerVars(missing)).toThrow(/ENABLE_THINKING/);
  });

  it('throws when a setting is absent rather than defaulting silently', () => {
    // Arrange
    const missing = TOML.replace(/^MAX_TOKENS.*$/m, '');
    // Act / Assert — a silent default would make the A/B measure a budget we do not ship
    expect(() => parseWranglerVars(missing)).toThrow(/MAX_TOKENS/);
  });

  it('reads the real wrangler.toml on disk', () => {
    // Arrange / Act
    const vars = wranglerVars();
    // Assert
    expect(vars.chatModel).toMatch(/^@cf\//);
    expect(vars.maxTokens).toBeGreaterThan(0);
  });
});

describe('buildEvalMessages', () => {
  it('sends the production system prompt plus the structured-evidence block', () => {
    // Arrange
    const testCase = CASES.find((c) => c.id === 'band_disclosure')!;
    // Act
    const messages = buildEvalMessages(testCase);
    // Assert
    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toContain('<security_rules>');
    expect(messages[0].content).toContain('<structured_context>');
    expect(messages[0].content).toContain('p10-p90 18-32');
    expect(messages.at(-1)).toEqual({
      role: 'user',
      content: `<user_query>${testCase.question}</user_query>`,
    });
  });

  it('always includes retrieved_context (even with zero matches) and omits the structured_context block when there are no blocks', () => {
    // Arrange
    const testCase = CASES.find((c) => c.id === 'no_evidence')!;
    // Act
    const messages = buildEvalMessages(testCase);
    // Assert — mirrors chat-stream.ts buildRagStream: buildGroundedContext
    // runs unconditionally (NO_EVIDENCE_BLOCK when matches is empty),
    // structured_context is the piece that's actually gated on the case
    // data. Checked via the CLOSING tag, not the opening one — the base
    // system prompt's own response_format rule 1 mentions the tag NAME in
    // prose ("...from <retrieved_context> or <structured_context>") on
    // every request, so `<structured_context>` alone is present regardless
    // of whether a block was actually wrapped in it.
    expect(messages[0].content).toContain('<retrieved_context>');
    expect(messages[0].content).not.toContain('</structured_context>');
  });

  it('omits the causal skeleton for a data_lookup-classified question', () => {
    // Arrange — 'no_evidence' asks "지금 울란바토르 PM2.5 수치 알려줘" (data_lookup, not causal/policy)
    const testCase = CASES.find((c) => c.id === 'no_evidence')!;
    // Act
    const messages = buildEvalMessages(testCase);
    // Assert
    expect(messages[0].content).not.toContain('<causal_reasoning>');
  });

  it('drops the structured-context layer for a general-intent question even when the fixture supplies blocks — regression for the missing wantsLiveData gate (code review, PR #49)', () => {
    // Arrange — same 'general' question as trajectory.eval.test.ts's assemble(),
    // but here a case explicitly hands buildEvalMessages a non-empty
    // structuredBlocks: the pre-fix version wrapped it anyway because it never
    // checked `intent !== 'general'` before chat-stream.ts:95's gate does.
    const testCase = {
      question: 'Globe 페이지 사용법 알려줘',
      structuredBlocks: ['[P] own-ML PM2.5 prediction — city: Seoul'],
      matches: [],
    };
    // Act
    const messages = buildEvalMessages(testCase);
    // Assert — closing tag, per the note above: the opening tag name always
    // appears in the base system prompt's own response_format prose.
    expect(messages[0].content).not.toContain('</structured_context>');
    expect(messages[0].content).not.toContain('city: Seoul');
  });
});

describe('extractAnswer', () => {
  it('reads result.response', () => {
    expect(extractAnswer({ result: { response: '  hi  ' } })).toEqual({
      text: 'hi',
      finishReason: null,
      neurons: null,
    });
  });

  it('reads the OpenAI-style choices shape with its finish reason', () => {
    // Arrange
    const json = { result: { choices: [{ message: { content: 'hi' }, finish_reason: 'length' }] } };
    // Act / Assert
    expect(extractAnswer(json)).toEqual({ text: 'hi', finishReason: 'length', neurons: null });
  });

  it('returns empty text for an empty answer — a real, measurable failure', () => {
    // Arrange — the thinking-budget failure: reasoning consumed everything
    // (probed live against this account's CHAT_MODEL at a 20-token cap — see
    // parseWranglerVars's doc comment).
    const json = { result: { response: '', finish_reason: 'length' } };
    // Act / Assert
    expect(extractAnswer(json)).toEqual({ text: '', finishReason: 'length', neurons: null });
  });

  it('throws on an unknown shape instead of scoring it as silence', () => {
    expect(() => extractAnswer({ result: { unexpected: 1 } })).toThrow(/shape mismatch/);
    expect(() => extractAnswer({})).toThrow(/shape mismatch/);
  });

  it('appends a budget hint when the shape mismatch carries finish_reason:"length" — the A-5 shape', () => {
    // Arrange — the exact envelope shape a live probe hit against this
    // account's CHAT_MODEL (2026-09-03, MAX_TOKENS=512): the reasoning model
    // exhausted its token budget before emitting any answer, and the
    // envelope's `message` object came back without a `content` field at
    // all (not merely an empty string) — a real production case, not a
    // hypothetical, that used to read as a plain "shape mismatch" with no
    // clue toward the real cause.
    const json = { result: { choices: [{ finish_reason: 'length' }] } };
    // Act / Assert
    expect(() => extractAnswer(json)).toThrow(/shape mismatch/);
    expect(() => extractAnswer(json)).toThrow(/finish_reason=length/);
    expect(() => extractAnswer(json)).toThrow(/token budget exhausted/);
  });

  it('omits the hint when finish_reason is present but not "length"', () => {
    const json = { result: { choices: [{ finish_reason: 'stop' }] } };
    expect(() => extractAnswer(json)).toThrow(/finish_reason=stop\)/);
    expect(() => extractAnswer(json)).not.toThrow(/token budget exhausted/);
  });

  it('surfaces a Workers AI error envelope', () => {
    expect(() => extractAnswer({ success: false, errors: [{ message: 'no such model' }] })).toThrow(
      /no such model/,
    );
  });

  it('reads result.usage.neurons when present — non-reasoning model A/B (2026-09-03) reports real neurons/turn', () => {
    const json = { result: { response: 'hi', usage: { neurons: 12.34 } } };
    expect(extractAnswer(json)).toEqual({ text: 'hi', finishReason: null, neurons: 12.34 });
  });
});

/** Responses in call order; `number` = an error status, `string` = an answer. */
function stubWorkersAi(sequence: Array<number | string>): typeof fetch {
  let call = 0;
  return vi.fn(async () => {
    const next = sequence[call++];
    if (typeof next === 'number') {
      return {
        ok: false,
        status: next,
        text: async () => `{"errors":[{"message":"AiError: Request timeout"}]}`,
      } as unknown as Response;
    }
    return { ok: true, status: 200, json: async () => ({ result: { response: next } }) } as unknown as Response;
  }) as unknown as typeof fetch;
}

const noSleep = async (): Promise<void> => {};
const REQ = { model: '@cf/test/model', question: '지금 서울 미세먼지 얼마나 심해?' };

describe('generateAnswer request body', () => {
  it('sends the deployed thinking and reasoning settings', async () => {
    // Arrange
    const fetchImpl = stubWorkersAi(['ok']);
    // Act
    await generateAnswer(REQ, fetchImpl, noSleep);
    // Assert
    const body = JSON.parse(vi.mocked(fetchImpl).mock.calls[0][1]!.body as string);
    expect(body.chat_template_kwargs).toEqual({ enable_thinking: wranglerVars().enableThinking });
    expect(body.reasoning_effort).toBe(wranglerVars().reasoningEffort);
  });
});

describe('generateAnswer retries', () => {
  it('rides out a transient 408 — one flaky timeout must not void a paid run', async () => {
    // Arrange — the failure class that killed a retired-worker A/B run
    const fetchImpl = stubWorkersAi([408, 'recovered answer']);
    // Act
    const result = await generateAnswer(REQ, fetchImpl, noSleep);
    // Assert
    expect(result.text).toBe('recovered answer');
  });

  it('retries 429 and 5xx too', async () => {
    const fetchImpl = stubWorkersAi([429, 503, 'ok']);
    await expect(generateAnswer(REQ, fetchImpl, noSleep)).resolves.toMatchObject({ text: 'ok' });
  });

  it('gives up after the attempt budget and says how many it spent', async () => {
    // Arrange
    const fetchImpl = stubWorkersAi([408, 408, 408, 408]);
    // Act / Assert
    await expect(generateAnswer(REQ, fetchImpl, noSleep)).rejects.toThrow(
      new RegExp(`after ${GENERATE_ATTEMPTS} attempts`),
    );
    expect(fetchImpl).toHaveBeenCalledTimes(GENERATE_ATTEMPTS);
  });

  it('does NOT retry a wrong model id or a bad token — retrying cannot fix those', async () => {
    // Arrange
    const fetchImpl = stubWorkersAi([404, 'never reached']);
    // Act / Assert
    await expect(generateAnswer(REQ, fetchImpl, noSleep)).rejects.toThrow(/HTTP 404/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('backs off linearly', () => {
    expect(retryDelayMs(1)).toBe(2_000);
    expect(retryDelayMs(2)).toBe(4_000);
  });
});
