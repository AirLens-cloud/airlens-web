// TEMPORARY, taken out before this is merged. It measures what the index would find, and what the
// model would write, if scripts/build-corpus.mjs were run with the texts of this commit.
import { describe, expect, it } from 'vitest';
import { corpus } from '../../../../../src/next/plain/corpus';
import { toExcerpt, type RetrievedMatch } from '../../../src/rag';
import type { CorpusVectorMetadata } from '../../../src/types';
import { generateAnswer, GENERATOR_ENABLED, wranglerVars } from '../../generate';

declare const process: { env: Record<string, string | undefined> };
const CLOUDFLARE = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}`;

const post = async (path: string, body: unknown) => {
  const res = await fetch(`${CLOUDFLARE}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.CLOUDFLARE_WORKERS_AI_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  expect(res.ok, `HTTP ${res.status}`).toBe(true);
  return (await res.json()) as { result: Record<string, unknown> };
};

async function embed(texts: string[]): Promise<number[][]> {
  let all: number[][] = [];
  for (let at = 0; at < texts.length; at += 60) {
    const { result } = await post('/ai/run/@cf/baai/bge-m3', { text: texts.slice(at, at + 60) });
    all = [...all, ...(result.data as number[][])];
  }
  return all;
}

const cosine = (a: number[], b: number[]) => {
  let [ab, aa, bb] = [0, 0, 0];
  for (let i = 0; i < a.length; i++) [ab, aa, bb] = [ab + a[i] * b[i], aa + a[i] ** 2, bb + b[i] ** 2];
  return ab / Math.sqrt(aa * bb);
};

const QUESTIONS: [q: string, expected: RegExp][] = [
  ['AQI 등급은 어떻게 계산하나요?', /^(methodology:aqi-conversion|faq:aqi-scale)$/],
  ['예측 불확실성 구간(p10-p90)은 무엇을 의미하나요?', /^methodology:uncertainty$/],
  ['위성 데이터로 대기질을 어떻게 추정하나요?', /^methodology:nature-satellite-derived$/],
  ['DQSS 점수가 뭔가요?', /^methodology:dqss$/],
  ['지금 이 값이 왜 안 보이는 거예요?', /^faq:value-not-showing$/],
  ['내일 공기 예보는 누가 계산한 거예요?', /^faq:forecast-source$/],
  ['What does DQSS mean?', /:dqss$/],
  ['What is SDID?', /:sdid$/],
  ['정책 효과는 어떻게 알아내나요?', /:(sdid|synthetic-control|estimated-effect|nature-inferred)$/],
  ['Do you have an API?', /^about:api/],
  ['데이터를 내려받을 수 있나요?', /^about:api/],
  ['내 위치를 저장하나요?', /^(legal:privacy|about:principles)/],
  ['Do I need an account?', /^(legal:privacy|about:principles|legal:terms)/],
  ['방 안 공기도 알려 주나요?', /^about:cannot$/],
  ['What is not finished yet?', /^about:roadmap$/],
  ['이 사이트로 뭘 할 수 있어요?', /^about:works$/],
  ['Where does your data come from?', /^faq:data-origin$/],
  ['지도 한 칸은 얼마나 넓은가요?', /^(legal:model:1|methodology:grid-vs-station|about:cannot)$/],
  ['틀린 숫자를 찾으면 어디에 알려요?', /^faq:wrong-number$/],
  ['How old is the forecast?', /^(faq:forecast-source|legal:model:2)$/],
  ['채팅은 어떤 모델이에요?', /^legal:model:6$/],
  ['Can I use this for medical decisions?', /^legal:(ai-disclaimer|terms|aup)/],
  ['나라별 연평균은 어떻게 구했어요?', /^legal:model:4$/],
  ['왜 다른 앱이랑 숫자가 달라요?', /^faq:other-number$/],
  ['PM2.5가 뭐예요?', /^glossary:pm25$/],
];
const ASKED: [q: string, times: number][] = [
  ['겨울에는 왜 공기가 나쁜 날이 더 많나요?', 3],
  ['DQSS 점수가 뭔가요?', 1],
  ['AQI 등급은 어떻게 계산하나요?', 1],
  ['What is not finished yet?', 1],
];

describe.skipIf(!GENERATOR_ENABLED)('TEMPORARY: the texts of this commit', () => {
  it('finds them, and the model finishes its answers', async () => {
    const texts = corpus();
    const all = await embed([
      ...texts.map(({ text }) => text),
      ...QUESTIONS.map(([q]) => q),
      ...ASKED.map(([q]) => q),
    ]);
    const vectors = all.slice(0, texts.length);
    const best = (vector: number[]): RetrievedMatch[] =>
      texts
        .map((one, i) => ({
          id: one.id,
          score: cosine(vector, vectors[i]),
          metadata: { ...one, excerpt: toExcerpt(one.text) } as unknown as CorpusVectorMetadata,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);
    const size = (matches: RetrievedMatch[]) =>
      matches.reduce((n, m) => n + (m.metadata?.excerpt?.length ?? 0), 0);
    const list = (matches: RetrievedMatch[]) => matches.map((m) => `${m.id} ${m.score.toFixed(2)}`).join(', ');

    let [three, five] = [0, 0];
    for (const [i, [q, expected]] of QUESTIONS.entries()) {
      const vector = all[texts.length + i];
      const found = best(vector);
      const rank = found.findIndex(({ id }) => expected.test(id)) + 1;
      if (rank > 0) five += 1;
      if (rank > 0 && rank < 4) three += 1;
      const { result } = await post('/vectorize/v2/indexes/airlens-assistant-corpus/query', {
        vector,
        topK: 5,
        returnMetadata: 'all',
      });
      const live = result.matches as RetrievedMatch[];
      console.log(`[new] ${rank || 'X'} | ${q} | ${list(found)} | ${size(found)} chars`);
      console.log(`[old]   | ${q} | ${list(live)} | ${size(live)} chars`);
    }
    console.log(`[new] of ${QUESTIONS.length}: within three ${three}, within five ${five}`);

    const { chatModel } = wranglerVars();
    await Promise.all(
      ASKED.flatMap(([question, times], i) =>
        Array.from({ length: times }, async (_, turn) => {
          let usage: unknown;
          const spy: typeof fetch = async (...args) => {
            const res = await fetch(...args);
            usage = ((await res.clone().json()) as { result?: { usage?: unknown } }).result?.usage;
            return res;
          };
          const matches = best(all[texts.length + QUESTIONS.length + i]);
          try {
            const { text, finishReason } = await generateAnswer({ model: chatModel, question, matches }, spy);
            console.log(
              `[answer] ${question} #${turn + 1} | ${finishReason} | ${JSON.stringify(usage)} | ${text.length} chars\n${text}\n[end]`,
            );
          } catch (error) {
            console.log(`[answer] ${question} #${turn + 1} | FAILED ${String(error)} | ${JSON.stringify(usage)}`);
          }
        }),
      ),
    );
  }, 420_000);
});
