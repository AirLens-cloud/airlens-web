// TEMPORARY, taken out before this is merged. Which way of cutting the texts lets a question find
// the one that answers it? Everything is embedded as the Worker would do it, and searched here.
import { describe, expect, it } from 'vitest';
import { DOCS } from '../../../../../src/next/about/texts';
import { WORDS } from '../../../../../src/next/methods/glossary';
import { corpus, type CorpusChunk } from '../../../../../src/next/plain/corpus';
import { DOCUMENT_NAMES, type DocumentId } from '../../../../../src/next/routes';

declare const process: { env: Record<string, string | undefined> };
const { CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_WORKERS_AI_TOKEN: TOKEN } = process.env;

const post = async (path: string, body: unknown) => {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  expect(res.ok, `HTTP ${res.status}`).toBe(true);
  return (await res.json()) as { result: Record<string, unknown> };
};

const known = new Map<string, number[]>();
async function embed(texts: string[]): Promise<number[][]> {
  const wanted = [...new Set(texts)].filter((text) => !known.has(text));
  for (let at = 0; at < wanted.length; at += 60) {
    const some = wanted.slice(at, at + 60);
    const { result } = await post('/ai/run/@cf/baai/bge-m3', { text: some });
    (result.data as number[][]).forEach((vector, i) => known.set(some[i], vector));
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
/** Those of retrieval.eval.test.ts, which want one very text among the first three. */
const STRICT: [q: string, id: string][] = [
  ['AQI 등급은 어떻게 계산하나요?', 'methodology:aqi-conversion'],
  ['예측 불확실성 구간(p10-p90)은 무엇을 의미하나요?', 'methodology:uncertainty'],
  ['위성 데이터로 대기질을 어떻게 추정하나요?', 'methodology:nature-satellite-derived'],
  ['DQSS 점수가 뭔가요?', 'methodology:dqss'],
  ['지금 이 값이 왜 안 보이는 거예요?', 'faq:value-not-showing'],
  ['내일 공기 예보는 누가 계산한 거예요?', 'faq:forecast-source'],
  ['How old is the forecast?', 'faq:forecast-source'],
  ['Where does your data come from?', 'faq:data-origin'],
  ['What is SDID?', 'glossary:sdid'],
  ['What is not finished yet?', 'about:roadmap'],
];

interface Text {
  id: string;
  title: string;
  /** Each becomes a vector of its own. */
  texts: string[];
}

const plain = (chunks: CorpusChunk[]): Text[] =>
  chunks.map(({ id, source_title: title, text }) => ({ id, title, texts: [text] }));

const unmarked = (text: string) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replaceAll('**', '');

/** The documents by their parts instead of by paragraphs. */
function byPart(texts: Text[]): Text[] {
  const parts = (Object.keys(DOCS) as DocumentId[]).flatMap((doc) =>
    DOCS[doc].parts.map(([part, text], at) => ({
      id: `legal:${doc}:${at + 1}`,
      title: `${DOCUMENT_NAMES[doc][0]}: ${part[0]}`,
      texts: [
        `${DOCUMENT_NAMES[doc][0]}: ${part[0]} (${DOCUMENT_NAMES[doc][1]}: ${part[1]})\n${unmarked(text)}`,
      ],
    })),
  );
  return [...texts.filter(({ id }) => !/^legal:(?!model:)[a-z-]+:\d+$/.test(id)), ...parts];
}

/** A note gets the line of the glossary that names it by its letters. */
function withLetters(texts: Text[]): Text[] {
  const words = WORDS.flatMap(([, list]) => list).filter(({ under }) => under);
  return texts.map((one) => {
    const word = words.find(({ under }) => one.id === `methodology:${under}`);
    if (!word) return one;
    const [en, ko] = one.texts[0].split('\n\n');
    const put = (text: string, lang: 0 | 1) => {
      const [name, ...rest] = text.split('\n');
      return [name, `${word.name[lang]}: ${word.means[lang]}`, ...rest].join('\n');
    };
    return { ...one, texts: [`${put(en, 0)}\n\n${put(ko, 1)}`] };
  });
}

const without = (texts: Text[], out: RegExp) => texts.filter(({ id }) => !out.test(id));

/** Each language apart, and the better of the two counts. */
const apart = (texts: Text[]): Text[] =>
  texts.map((one) => {
    const both = one.texts[0].split('\n\n');
    return both.length === 2 && /[가-힣]/.test(both[1]) ? { ...one, texts: both } : one;
  });

const download = (texts: Text[]): Text[] =>
  texts.map((one) =>
    one.id !== 'about:api'
      ? one
      : {
          ...one,
          texts: [
            one.texts[0]
              .replace('It is read-only', 'With it, a program can download our values. It is read-only')
              .replace('읽기만 할 수 있고', '프로그램으로 저희 값을 내려받는 길입니다. 읽기만 할 수 있고'),
          ],
        },
  );

describe.skipIf(!TOKEN)('TEMPORARY: ways to cut the texts', () => {
  it('compares them', async () => {
    const now = plain(corpus());
    const parts = byPart(now);
    const letters = withLetters(parts);
    const ways: [name: string, texts: Text[]][] = [
      ['as it is', now],
      ['by part', parts],
      ['by part, letters', letters],
      ['by part, letters, download', download(letters)],
      ['by part, letters, download, no api-paths', without(download(letters), /api-paths/)],
      ['by part, letters, no whole documents', without(letters, /^legal:[a-z-]+$/)],
      ['by part, letters, languages apart', apart(letters)],
      ['by part, letters, download, no api-paths, languages apart', apart(without(download(letters), /api-paths/))],
    ];
    const asked = await embed(QUESTIONS.map(([q]) => q));
    const strictly = await embed(STRICT.map(([q]) => q));
    for (const [name, texts] of ways) {
      const flat = texts.flatMap((one) => one.texts.map((text) => ({ one, text })));
      const vectors = await embed(flat.map(({ text }) => text));
      const search = (vector: number[]) => {
        const best = new Map<string, { one: Text; score: number }>();
        flat.forEach(({ one }, i) => {
          const score = cosine(vector, vectors[i]);
          if (score > (best.get(one.id)?.score ?? -1)) best.set(one.id, { one, score });
        });
        return [...best.values()].sort((a, b) => b.score - a.score);
      };
      let [first, three, five, reciprocal] = [0, 0, 0, 0];
      let misses = '';
      for (const [i, [q, answers]] of QUESTIONS.entries()) {
        const found = search(asked[i]);
        const rank = found.findIndex(({ one }) => answers.test(`${one.id} ${one.title}`)) + 1;
        reciprocal += 1 / rank;
        if (rank === 1) first += 1;
        if (rank <= 3) three += 1;
        if (rank <= 5) five += 1;
        else misses += `\n    ${rank} ${q} | ${found.slice(0, 5).map(({ one }) => one.id).join(', ')}`;
      }
      const strict = STRICT.map(([q, id], i) => `${search(strictly[i]).findIndex(({ one }) => one.id === id) + 1}`);
      console.log(
        `[way] ${name}: ${texts.length} texts, ${flat.length} vectors | first ${first}, within three ${three}, within five ${five} of ${QUESTIONS.length} | ${(reciprocal / QUESTIONS.length).toFixed(3)} | strict ${strict.join(' ')}${misses}`,
      );
    }
  }, 300_000);
});
