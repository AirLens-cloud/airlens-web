/**
 * What stands at /legal/…: how this site works, in plain words. These are drafts that no lawyer
 * has read. Each says only what the code does, so whoever changes that changes the text with it.
 */
import type { Both } from '../lib/lang'
import type { DocumentId } from '../routes'

export interface Doc {
  about: Both
  /** The day of its last change. */
  changed: string
  /** In English only so far, with the marks of `Marked`. The model card is in models.ts. */
  parts: [name: Both, text: string][]
}

/** What stands above each of them. */
export const writeState = (day: string, isEnglish: boolean): Both => [
  `Draft 0.1, not checked by a lawyer yet. Last changed on ${day}.${
    isEnglish ? ' It has not been written in Korean yet.' : ''
  }`,
  `초안 0.1이고 아직 변호사 검토를 받지 않았습니다. 마지막으로 고친 날은 ${day}입니다.${
    isEnglish ? ' 한국어판이 아직 없어 영어 원문을 그대로 싣습니다.' : ''
  }`,
]

/** The assistant may keep what is asked only while the privacy text says that it does, for how
    long, and that nobody can have one conversation deleted (workers/assistant/wrangler.toml). */
const PRIVACY: Doc['parts'] = [
  [
    ['No accounts, no ads', '계정도 광고도 없습니다'],
    'There is nothing to sign up for, so we hold no name, no email address and no profile of you. The site sets no cookies and shows no ads.',
  ],
  [
    ['Where you are', '위치'],
    `When you first open the site, Cloudflare, the company that delivers it, guesses your city from your IP address, and the screens start with the air there. We do not record the guess. Your browser keeps it until you close the tab.

Your device is asked where it is only after you press the button for it. That place stays in the memory of the tab and is gone when you leave the page.

To show the weather there, your browser sends the coordinates, rounded to about a kilometer, to our server, which asks Open-Meteo for it. Open-Meteo sees our server and not you.`,
  ],
  [
    ['What stays in your browser', '브라우저에 남는 것'],
    'The city you picked, your language and whether you paused the motion stay until you clear them. The guessed city and how far down you had read are gone when you close the tab. All of it is there so that the screens open the way you left them.',
  ],
  [
    ['Counting visits', '방문자 수 세기'],
    'We count visits with [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/). It uses no cookies, keeps nothing in your browser and does not try to recognize you. We see totals: which pages were opened, from which countries and sites, on what kinds of device and browser, and how fast they loaded.',
  ],
  [
    ['Your IP address', '접속 주소(IP)'],
    `Every website sees the address that asks for it. Cloudflare sees yours when it sends you this one, and so does Hugging Face, where our data files are, when your browser fetches them.

We use it only to keep one visitor from using up what all share. For the weather and our API, requests are counted by address, a minute at a time, and the counts are gone within minutes. For the chat, questions are counted under a key derived from your IP address, the date and a secret. The key is a hash that cannot be read back into an address. It rotates daily and is deleted after about a day.

Cloudflare also keeps a record of the requests to the chat’s server, for up to seven days. It has your IP address, the rough place that this points to, your browser and the page that you came from, but nothing that you typed.`,
  ],
  [
    ['The chat', '채팅'],
    `On the [Methods](/methodology#ask) screen you can ask a question. Nothing happens there until you send one. [Cloudflare Turnstile](https://www.cloudflare.com/turnstile-privacy-policy/) then checks that you are a person. For that it looks at your IP address, your browser and how it connects, and Cloudflare may also use this to get better at telling people from bots.

Your question goes to our server at Cloudflare, along with up to four questions before it and their replies. There a language model on Cloudflare Workers AI writes the reply. Do not put personal or confidential information into it.`,
  ],
  [
    ['What we keep of the chat', '채팅에서 남기는 것'],
    `AirLens keeps a copy of those exchanges. Each question and its reply are stored after personal details are masked, together with the time, the language and the page you asked from, the titles of the texts that the model was given and how well they matched, how long the reply was and took, how it ended, and a number that ties the turns of one conversation together. Your IP address, your browser and the number of your session are not stored with it.

We use this to find wrong answers and gaps in the texts that the chat reads. It first waits at Cloudflare, for seven days at most, and then moves to a server that we rent from Microsoft in South Korea.`,
  ],
  [
    ['How personal details are masked', '개인정보를 가리는 방법'],
    `Masking happens in the same request, before anything is written. The filter replaces email addresses, phone numbers, resident and foreign registration numbers, card and bank account numbers, business registration numbers, and passport and vehicle numbers, along with any link that has a query string. Coordinates are cut to about a kilometer, so that a question about a place still makes sense.

The filter goes by patterns and misses things. It does not look for names at all.

The text of questions and replies is destroyed after 90 days. The technical details are kept.`,
  ],
  [
    ['Deleting it', '지우기'],
    `What your browser keeps is yours to delete: clear the data of this site in its settings.

With nothing tying a conversation to a person, we cannot tell whether a stored one is yours, and therefore cannot honour a request to delete a specific one. The masking and the 90 days are there instead, for everyone and without asking.`,
  ],
  [
    ['Asking us', '문의'],
    'Write to [joy@airlens.cloud](mailto:joy@airlens.cloud). We then have your message and your address, and use them to answer you. Who runs the site is at the foot of every page.',
  ],
]

const TERMS: Doc['parts'] = [
  [
    ['What this covers', '적용 범위'],
    'This website and its public API. There is no app.',
  ],
  [['Price', '요금'], 'Both are free. There is nothing to pay and nothing to subscribe to.'],
  [
    ['What the values are', '값의 성격'],
    'They are estimates, forecasts and readings, which can be late, wrong or missing. We offer them as they are. The [AI disclaimer](/legal/ai-disclaimer) says what each model claims.',
  ],
  [
    ['The API', 'API'],
    'It is offered as it is, too. How often you can call it, and what you may not do with it, is in [Acceptable use](/legal/aup).',
  ],
  [
    ['Whose data it is', '자료의 주인'],
    'Most of it is made by others, and each source has terms of its own. [Trust](/trust#sources) lists them all.',
  ],
  [
    ['What we cannot look up', '찾아 드릴 수 없는 것'],
    'Without accounts we have no record of who did what here, and could not look it up in a dispute. The little that is kept is in [Privacy](/legal/privacy).',
  ],
]

const AI_DISCLAIMER: Doc['parts'] = [
  [
    ['What this covers', '적용 범위'],
    'The models whose output you see on this site, and no others. How they were made is on the [model card](/legal/model-card).',
  ],
  [
    ['The map', '지도'],
    'Its PM2.5 is an estimate of the model GEFS-Aerosols, which NOAA runs and we do not. Nobody measured it. One value stands for a cell about 100 km across, and it comes without a range.',
  ],
  [
    ['The city forecast', '도시 예보'],
    'It is from CAMS, a model of Copernicus, and we get it through Open-Meteo. It has one number for each hour and does not say how sure it is. For some cities we add a range of our own, which is made to hold eight readings out of ten.',
  ],
  [
    ['Yearly averages', '나라별 연평균'],
    'They are estimates that Washington University in St. Louis makes from satellites, a chemistry model and ground stations. What stations measured can differ, and the screens say by how much. For South Korea we also show what its government measured.',
  ],
  [
    ['The chat', '채팅'],
    'A language model writes its replies from texts of this site and, for some questions, from our own estimates. It can be wrong and sound sure. Where a reply and a screen disagree, trust the screen.',
  ],
  [
    ['Stories', '글'],
    'AI writes our stories from the sources that they link to. Check there what matters to you. News from elsewhere is by the newsroom that is named with it.',
  ],
  [
    ['Pictures', '그림'],
    'The haze over a landscape is drawn from a PM2.5 value. The landscape itself is footage of Seoul or Tokyo, or a scene made with AI that shows no real place. The screen says which. The smoke over our stories and the room that you read them in are made with AI too, and stand for no value.',
  ],
  [
    ['What not to use it for', '쓰지 말아야 할 곳'],
    'None of this is made for medical, legal or investment decisions.',
  ],
  [
    ['When there is no value', '값이 없을 때'],
    'We would rather cover the view than guess, and we say why. In our words it is then [withheld](/glossary#withheld). A value that is there but old is [stale](/glossary#stale).',
  ],
]

const ACCEPTABLE_USE: Doc['parts'] = [
  [
    ['How often', '호출 횟수'],
    'One address can call the API 120 times a minute. Do not try to get around that.',
  ],
  [
    ['Copying the site', '긁어 가기'],
    'Do not scrape the screens to rebuild the data behind them. Use the [API](/trust#api) instead.',
  ],
  [
    ['Credit', '출처 표시'],
    'Name the source next to the values that you use, and keep to its terms. [Trust](/trust#api) says whose they are, and what those terms are. What the API calls **observed_pm25** is a reading of AirKorea that we get through OpenAQ. The response does not say so yet.',
  ],
  [
    ['Attacks', '공격'],
    'Do not flood the site, break into it, or do anything else that keeps others from using it.',
  ],
]

const DATA_CONTRIBUTION: Doc['parts'] = [
  [
    ['Today', '지금'],
    'No screen of this site takes measurements, photos or research from you.',
  ],
  [
    ['Before that changes', '달라지기 전에'],
    'This page would first have to say what we take, what of it becomes public, how long we keep it and what you can take back.',
  ],
  [
    ['What you can do now', '지금 할 수 있는 일'],
    'If a value looks wrong to you, write to [joy@airlens.cloud](mailto:joy@airlens.cloud) with the city and the hour.',
  ],
]

export const DOCS: Record<DocumentId, Doc> = {
  privacy: {
    about: ['What we collect, and what we do not.', '무엇을 모으고 무엇을 모으지 않는지.'],
    changed: '2026-12-25',
    parts: PRIVACY,
  },
  terms: {
    about: [
      'A free website, without a contract that you sign up for.',
      '무료 웹사이트이고, 가입하며 맺는 계약이 없습니다.',
    ],
    changed: '2026-12-25',
    parts: TERMS,
  },
  'ai-disclaimer': {
    about: [
      'What each model claims, and where its claim stops.',
      '모델마다 무엇을 말하고 어디서 멈추는지.',
    ],
    changed: '2026-12-25',
    parts: AI_DISCLAIMER,
  },
  aup: {
    about: ['Rules for the API and the site.', 'API와 사이트를 쓰는 규칙.'],
    changed: '2026-12-25',
    parts: ACCEPTABLE_USE,
  },
  'data-contribution': {
    about: ['There is nowhere to send data yet.', '아직 자료를 보낼 곳이 없습니다.'],
    changed: '2026-12-25',
    parts: DATA_CONTRIBUTION,
  },
  'model-card': {
    about: [
      'The models behind what you see: what they learned from, and where they go wrong.',
      '화면 뒤에서 도는 모델들이 무엇으로 배웠고 어디서 틀리는지.',
    ],
    changed: '2026-12-25',
    parts: [],
  },
}
