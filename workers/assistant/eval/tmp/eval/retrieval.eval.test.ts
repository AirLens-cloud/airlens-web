// TEMPORARY, taken out before this is merged. It measures what the index would find, and what the
// model would write, if scripts/build-corpus.mjs were run with the texts of this commit.
import { describe, expect, it } from 'vitest';
import { corpus, type CorpusChunk } from '../../../../../src/next/plain/corpus';
import { toExcerpt, type RetrievedMatch } from '../../../src/rag';
import type { CorpusVectorMetadata } from '../../../src/types';
import { generateAnswer, wranglerVars } from '../../generate';

declare const process: { env: Record<string, string | undefined> };
const { CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_WORKERS_AI_TOKEN: TOKEN } = process.env;

const known = new Map<string, number[]>();
async function embed(texts: string[]): Promise<number[][]> {
  const wanted = [...new Set(texts)].filter((text) => !known.has(text));
  for (let at = 0; at < wanted.length; at += 60) {
    const some = wanted.slice(at, at + 60);
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/run/@cf/baai/bge-m3`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: some }),
    });
    expect(res.ok, `HTTP ${res.status}`).toBe(true);
    const { result } = (await res.json()) as { result: { data: number[][] } };
    result.data.forEach((vector, i) => known.set(some[i], vector));
  }
  return texts.map((text) => known.get(text)!);
}

const cosine = (a: number[], b: number[]) => {
  let [ab, aa, bb] = [0, 0, 0];
  for (let i = 0; i < a.length; i++) [ab, aa, bb] = [ab + a[i] * b[i], aa + a[i] ** 2, bb + b[i] ** 2];
  return ab / Math.sqrt(aa * bb);
};

/** What answers it, by id and title. */
const QUESTIONS: [q: string, answers: RegExp][] = [
  ['AQI 등급은 어떻게 계산하나요?', /aqi-conversion|faq:aqi-scale/],
  ['예측 불확실성 구간(p10-p90)은 무엇을 의미하나요?', /uncertainty|p10-p90/],
  ['위성 데이터로 대기질을 어떻게 추정하나요?', /satellite-derived|Yearly averages/],
  ['DQSS 점수가 뭔가요?', /:dqss /],
  ['지금 이 값이 왜 안 보이는 거예요?', /value-not-showing/],
  ['내일 공기 예보는 누가 계산한 거예요?', /forecast-source|City forecast|The city forecast/],
  ['정책 효과는 어떻게 알아내나요?', /:sdid|inferred|synthetic-control/],
  ['데이터를 내려받을 수 있나요?', /about:api|own-work/],
  ['내 위치를 저장하나요?', /Where you are|What stays/],
  ['방 안 공기도 알려 주나요?', /about:cannot/],
  ['이 사이트로 뭘 할 수 있어요?', /about:works/],
  ['지도 한 칸은 얼마나 넓은가요?', /grid-cell|grid-vs-station|on the map|The map/],
  ['틀린 숫자를 찾으면 어디에 알려요?', /wrong-number|What you can do now/],
  ['채팅은 어떤 모델이에요?', /: The chat/],
  ['나라별 연평균은 어떻게 구했어요?', /Yearly averages/],
  ['왜 다른 앱이랑 숫자가 달라요?', /other-number/],
  ['PM2.5가 뭐예요?', /glossary:pm25/],
  ['초미세먼지랑 미세먼지는 뭐가 달라요?', /glossary:pm/],
  ['광고가 있나요?', /principles|no ads/],
  ['유료예요?', /principles|Price/],
  ['채팅에 쓴 내용은 얼마나 보관하나요?', /What we keep|masked/],
  ['글은 누가 썼어요?', /Our stories|AI disclaimer: Stories/],
  ['풍경이 덮여 있는 건 왜 그래요?', /withheld|no value|value-not-showing/],
  ['예측 범위는 얼마나 맞아요?', /Forecast range|uncertainty/],
  ['한국 말고 다른 나라 관측값도 있어요?', /about:roadmap|data-origin/],
  ['앱으로도 볼 수 있어요?', /What this covers/],
  ['논문에 이 값을 써도 되나요?', /own-work|Credit/],
  ['오존 값은 어디서 봐요?', /glossary:o3|about:api/],
  ['연기는 어떻게 그린 거예요?', /glossary:smoke|Pictures/],
  ['What does DQSS mean?', /:dqss /],
  ['What is SDID?', /:sdid /],
  ['Do you have an API?', /about:api/],
  ['Do I need an account?', /principles|No accounts/],
  ['What is not finished yet?', /about:roadmap/],
  ['Where does your data come from?', /data-origin/],
  ['How old is the forecast?', /forecast-source|City forecast|data-age/],
  ['Can I use this for medical decisions?', /What not to use it for/],
  ['What can I do here?', /about:works/],
  ['Is this measured or estimated?', /nature-overview|glossary:nature |observ|nature-analysis|The map/],
  ['Which model makes the forecast?', /forecast-source|City forecast|The city forecast|Forecast range/],
  ['Can I scrape the site?', /Copying the site/],
  ['Do you use cookies?', /No accounts|Counting visits|principles/],
  ['How do I cite the data?', /Credit|own-work/],
  ['Did the policy work?', /:sdid|inferred/],
  ['How big is a grid cell?', /grid-cell|grid-vs-station/],
  ['Why is the view covered?', /withheld|no value|value-not-showing/],
  ['Are the levels official?', /aqi/],
];
/** Those of retrieval.eval.test.ts. */
const GATE: [q: string, answers: string[]][] = [
  ['AQI 등급은 어떻게 계산하나요?', ['methodology:aqi-conversion', 'faq:aqi-scale']],
  ['예측 불확실성 구간(p10-p90)은 무엇을 의미하나요?', ['methodology:uncertainty', 'glossary:p10-p90']],
  ['위성 데이터로 대기질을 어떻게 추정하나요?', ['methodology:nature-satellite-derived', 'glossary:satellite-derived']],
  ['DQSS 점수가 뭔가요?', ['methodology:dqss', 'glossary:dqss']],
  ['지금 이 값이 왜 안 보이는 거예요?', ['faq:value-not-showing']],
  ['내일 공기 예보는 누가 계산한 거예요?', ['faq:forecast-source', 'faq:data-origin']],
];
const VISITORS = [
  '이 사이트로 뭘 할 수 있어요?',
  '여기서 뭐 볼 수 있어요?',
  'What can I do here?',
  'What does this site show?',
  'What can AirLens do?',
];
const ASKED: [q: string, times: number][] = [
  ['겨울에는 왜 공기가 나쁜 날이 더 많나요?', 3],
  ['AQI 등급은 어떻게 계산하나요?', 3],
  ['DQSS 점수가 뭔가요?', 1],
  ['데이터를 내려받을 수 있나요?', 1],
  ['이 사이트로 뭘 할 수 있어요?', 1],
  ['내 위치를 저장하나요?', 1],
  ['What is SDID?', 1],
];

/** The list of what works, with other words over it. */
const works = (texts: CorpusChunk[], change: (en: string[], ko: string[]) => string): CorpusChunk[] =>
  texts.map((one) => {
    if (one.id !== 'about:works') return one;
    const [en, ko] = one.text.split('\n\n').map((text) => text.split('\n'));
    return { ...one, text: change(en, ko) };
  });
const SITE = ['What you can do on this site', '이 사이트에서 할 수 있는 일'];
const names = (list: string[]) => list.slice(1).map((text) => text.split(': ')[0]).join(', ');

async function search(texts: CorpusChunk[], question: string) {
  const [vector] = await embed([question]);
  const vectors = await embed(texts.map(({ text }) => text));
  return texts.map((one, i) => ({ one, score: cosine(vector, vectors[i]) })).sort((a, b) => b.score - a.score);
}
async function rankOf(texts: CorpusChunk[], question: string, right: (one: CorpusChunk) => boolean) {
  return (await search(texts, question)).findIndex(({ one }) => right(one)) + 1;
}

describe.skipIf(!TOKEN)('TEMPORARY: the texts of this commit', () => {
  it('finds them, and the model finishes its answers', async () => {
    const now = corpus();
    const ways: [name: string, texts: CorpusChunk[]][] = [
      ['as committed', now],
      [
        'works, a line more',
        works(now, (en, ko) =>
          [en[0], SITE[0], ...en.slice(1), '', ko[0], SITE[1], ...ko.slice(1)].join('\n'),
        ),
      ],
      [
        'works, another heading',
        works(now, (en, ko) => [SITE[0], ...en.slice(1), '', SITE[1], ...ko.slice(1)].join('\n')),
      ],
      [
        'works, the names alone',
        works(now, (en, ko) => `${SITE[0]}: ${names(en)}\n\n${SITE[1]}: ${names(ko)}`),
      ],
    ];
    await embed([...QUESTIONS, ...GATE, ...ASKED].map(([q]) => q as string).concat(VISITORS));
    for (const [name, texts] of ways) {
      let [first, three, five, reciprocal] = [0, 0, 0, 0];
      let misses = '';
      for (const [q, answers] of QUESTIONS) {
        const found = await search(texts, q);
        const rank = found.findIndex(({ one }) => answers.test(`${one.id} ${one.source_title}`)) + 1;
        reciprocal += 1 / rank;
        if (rank === 1) first += 1;
        if (rank <= 3) three += 1;
        if (rank <= 5) five += 1;
        const list = found.slice(0, 5).map(({ one, score }) => `${one.id} ${score.toFixed(2)}`).join(', ');
        if (rank > 5) misses += `\n    ${rank} ${q} | ${list}`;
        if (texts === now) console.log(`[found] ${rank} | ${q} | ${list}`);
      }
      let gate = '';
      for (const [q, answers] of GATE) gate += ` ${await rankOf(texts, q, ({ id }) => answers.includes(id))}`;
      let visitors = '';
      for (const q of VISITORS) visitors += ` ${await rankOf(texts, q, ({ id }) => id === 'about:works')}`;
      console.log(
        `[way] ${name}: ${texts.length} texts | first ${first}, within three ${three}, within five ${five} of ${QUESTIONS.length} | ${(reciprocal / QUESTIONS.length).toFixed(3)} | gate${gate} | works${visitors}${misses}`,
      );
    }

    const { chatModel } = wranglerVars();
    await Promise.all(
      ASKED.flatMap(([question, times]) =>
        Array.from({ length: times }, async (_, turn) => {
          let usage: unknown;
          const spy: typeof fetch = async (...args) => {
            const res = await fetch(...args);
            usage = ((await res.clone().json()) as { result?: { usage?: unknown } }).result?.usage;
            return res;
          };
          const matches: RetrievedMatch[] = (await search(now, question)).slice(0, 5).map(({ one, score }) => ({
            id: one.id,
            score,
            metadata: { ...one, excerpt: toExcerpt(one.text) } as unknown as CorpusVectorMetadata,
          }));
          const given = matches.map(({ id }) => id).join(', ');
          try {
            const { text, finishReason } = await generateAnswer({ model: chatModel, question, matches }, spy);
            console.log(
              `[answer] ${question} #${turn + 1} | ${finishReason} | ${JSON.stringify(usage)} | ${text.length} chars | ${given}\n${text}\n[end]`,
            );
          } catch (error) {
            console.log(`[answer] ${question} #${turn + 1} | FAILED ${String(error)} | ${JSON.stringify(usage)} | ${given}`);
          }
        }),
      ),
    );
  }, 480_000);
});
