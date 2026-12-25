/**
 * legal.ts — content for the 6 `/legal/*` documents (Legal.tsx).
 *
 * All 6 are "V0.1 DRAFT — under review": no counsel review has happened yet
 * (page-specs/trust-center-and-legal.md §4, §6). Structure and factual claims
 * are honest and grounded in what this repo actually does (no accounts, no
 * server storage, no payments — see WEB_ARCHITECTURE.md §4.1) but the legal
 * *language* itself has not been drafted or reviewed by counsel. Do not treat
 * this copy as a finished legal document.
 *
 * en/ko equal-force requirement (page-specs D7): both language versions must
 * carry the same "last updated" date and be revised together. Korean has not
 * been written yet — each doc says so honestly rather than shipping a
 * mistranslation or a silent placeholder.
 */

export type LegalDocId = 'privacy' | 'terms' | 'ai-disclaimer' | 'aup' | 'data-contribution' | 'model-card'

export interface LegalDoc {
  id: LegalDocId
  order: number
  title: string
  /** ISO date — must match across en/ko once ko exists (D7 simultaneous-revision rule). */
  lastUpdated: string
  /** Plain-language summary shown above the body — not legal language, an orientation aid. */
  summary: string
  body: string[]
}

export const KOREAN_PENDING_NOTICE =
  'Korean version pending. This document currently exists in English only; the Korean translation has not been written yet.'

export const LEGAL_DOCS: LegalDoc[] = [
  {
    id: 'privacy',
    order: 1,
    title: 'Privacy',
    lastUpdated: '2026-12-25',
    summary: 'What AirLens collects, and what it deliberately does not.',
    body: [
      'AirLens has no user accounts. There is no sign-up, no email address on file, and no account identifier tied to a person.',
      'On your first visit Cloudflare, which delivers this site, guesses roughly where you are from your IP address, and the pages start with the air there. AirLens does not record that guess. Where your device is gets asked only when you press the button for it, and the answer stays in the memory of the open tab. To show the weather for a place, your browser sends its coordinates, rounded to about a kilometre, to an AirLens server, which fetches the weather from Open-Meteo.',
      'The city you pick, your language and settings like these are stored in your browser and nowhere else.',
      'The Field Assistant chat is optional and does nothing until you open it. When you do, Cloudflare Turnstile checks that you are a person, for which it looks at your IP address, your browser and how it connects. When you send something, that message and the recent turns of the same conversation go to an AirLens worker running on Cloudflare, which passes them to Cloudflare Workers AI to generate the reply — Cloudflare processes that text on AirLens’s behalf. Text you type into the chat leaves your browser by design, so do not put personal or confidential information into it.',
      'AirLens keeps a copy of those exchanges. Each turn — your question and the assistant’s reply — is stored after personal identifiers are masked, alongside technical details of the exchange: the page and language you asked from, how long the reply took, how closely the documentation search matched, and whether the reply was cut short. The purpose is narrow: finding quality regressions and gaps in the documentation the assistant searches. Nothing you type is linked to you, and no identifier that could be traced back to you is stored with it.',
      'Masking happens in the same request, before anything is written. The filter replaces email addresses, phone numbers, resident and foreign registration numbers, card and bank account numbers, business registration numbers, and passport and vehicle numbers, along with anything in the query string of a link; precise coordinates are rounded to roughly a kilometre rather than removed, so a question about a place still makes sense. That filter is pattern-based and imperfect — it does not attempt to recognise names — which is why the advice above stands: do not type personal or confidential information into the chat. The copy first waits at Cloudflare, for seven days at most, and then moves to a server that AirLens rents from Microsoft in South Korea. Stored question and reply text is destroyed after 90 days; the technical details above are kept beyond that.',
      'To stop a single visitor from exhausting the shared daily budget the assistant runs on, the chat worker counts requests against a key derived from your IP address. That key is a salted hash, recomputed each UTC day, so it rotates daily and cannot be read back to an address, and the counter holds nothing but a number.',
      'Every website sees the address that asks for it. Cloudflare sees yours when it delivers this one. So do Hugging Face, where the data files are, Google, where the fonts are, and the newsrooms and video sites whose pictures and videos stand on a page, when your browser fetches these.',
      'The weather service and the public API count requests by the address itself, a minute at a time, and those counts are gone within minutes. Cloudflare also keeps a record of the requests to the chat’s server for up to seven days: with your IP address, the rough place it points to, your browser and the page you came from, but nothing that you typed.',
      'AirLens counts visits with Cloudflare Web Analytics. It sets no cookies, keeps nothing in your browser and does not try to recognise you. AirLens sees totals: which pages were opened, from which countries and sites, on what kinds of device and browser, and how fast they loaded.',
      'Because there is no account, there is no "delete my account" flow to offer. Data saved in your browser is under your control — clearing site storage removes it.',
      'For the stored chat turns, that cuts both ways, and it is worth stating plainly rather than leaving implied: with nothing tying a conversation to a person, AirLens has no way to verify that a particular stored conversation is yours, and therefore cannot honour a request to delete a specific one. The 90-day destruction and the masking that happens before storage are what stand in for that — they run automatically and are not something you have to ask for.',
    ],
  },
  {
    id: 'terms',
    order: 2,
    title: 'Terms',
    lastUpdated: '2026-12-25',
    summary: 'The service is web-only, free, and does not involve a contract you sign up for.',
    body: [
      'This document covers the AirLens web product only. There is no companion mobile app covered here.',
      'AirLens is free to use and involves no payment, subscription, or billing relationship of any kind.',
      'Public API and MCP access is offered as-is; rate limits and acceptable use are described in the AUP.',
      'Because there are no accounts, AirLens keeps no per-user record of activity. What is kept for a while is described in Privacy: counters against abuse, masked chat turns, and Cloudflare’s own record of the requests to the chat’s server. In a dispute AirLens could therefore not look up who did what here.',
      'This is a V0.1 draft and has not been reviewed by counsel (see the banner on every legal page).',
    ],
  },
  {
    id: 'ai-disclaimer',
    order: 3,
    title: 'AI Disclaimer',
    lastUpdated: '2026-12-25',
    summary: 'What each deployed model actually claims, and its limits — only for models that produce output on this site.',
    body: [
      'This disclaimer covers only the models that currently produce output on this site. Models under research or planned for a future mobile app are not listed here — listing a model that produces nothing on this site would misrepresent what is actually live.',
      'PM2.5 grid (Globe, Today): an estimate from NOAA’s GEFS-Aerosols model, which AirLens does not run. It is not a ground measurement, and it comes without an uncertainty band or a quality grade. The city forecast is Copernicus CAMS output and has no band either. AirLens adds a p10–p90 range of its own for some of the cities (Insights).',
      'Policy comparison (Insights): a statistical comparison of a country with others (synthetic difference-in-differences). Do not read or quote its numbers as effects of a policy. When they were re-checked on 2026-12-24, the comparison countries were not similar enough, and in Europe PM2.5 fell in neighbouring countries too.',
      'Field Assistant (chat, every page): a language model answering from AirLens documentation it retrieves at question time and, for some questions, from AirLens’s own estimates — not a source of new measurements. On a country page it is also given the policy comparison above, and the same limits hold for what it says about it. It can be wrong, and it can be confidently wrong: check the citations it shows, and check a number on the page that shows it, if one does.',
      'No model on this site is intended for medical, legal, or investment decisions. Values described as forecast or inferred are estimates, and this site says so at the value, not only in this document.',
      'Where a value cannot be produced with acceptable confidence, AirLens withholds it rather than guessing — see the Glossary entry for "withheld."',
    ],
  },
  {
    id: 'aup',
    order: 4,
    title: 'Acceptable Use Policy',
    lastUpdated: '2026-12-25',
    summary: 'Rules for the public API and MCP access.',
    body: [
      'Automated access to the public REST/MCP endpoints must respect published rate limits. Do not attempt to circumvent them.',
      'Scraping the site to reconstruct a private copy of the underlying datasets, rather than using the public API, is not permitted.',
      'Name the source next to the values that you use, and keep to its terms (ATTRIBUTION.md in the public repository of this site lists both). What the API calls observed_pm25 is a reading of AirKorea, read through OpenAQ: name the source, change nothing. The response does not say so yet.',
      'Denial-of-service attempts, automated credential stuffing (not applicable — there are no credentials), and any attempt to disrupt availability for other visitors are prohibited.',
    ],
  },
  {
    id: 'data-contribution',
    order: 5,
    title: 'Data Contribution',
    lastUpdated: '2026-12-25',
    summary: 'This site does not take data or research from you today.',
    body: [
      'No page of this site takes measurements, photos or research from you. Research Commons is not open for submissions.',
      'Before that changes, this document has to say what is taken, what of it becomes public, how long it is kept and what you can take back.',
      'If a value looks wrong to you, write to joy@airlens.cloud with the city and the hour.',
    ],
  },
  {
    id: 'model-card',
    order: 6,
    title: 'Model Card',
    lastUpdated: '2026-12-25',
    summary: 'Regulatory-style disclosure for models whose output you see on this site — nothing planned, nothing from the mobile app.',
    body: [
      'This card lists only models whose output is rendered somewhere on this site today. A model with no page showing its output is not listed here.',
      'Each entry below states who runs the model, where it is used and what kind of value it produces (its "nature," per the Glossary). For the models AirLens runs it links to the technical model card on Hugging Face where the training and evaluation detail actually lives — this document does not duplicate that detail.',
      'Fields marked TBD are genuinely not yet finalized. TBD never means the field is silently blank or filled with a placeholder number.',
    ],
  },
]

export interface DeployedModelCardEntry {
  name: string
  /** Who runs the model — AirLens only reads the output of an external one. */
  operator: string
  usedAt: { label: string; href: string }
  nature: string
  hfCardUrl: string | null
  lastPublished: string | null
  contentHash: string | null
  /** 'external' = run by someone else, so AirLens has no card of its own to publish. */
  status: 'published' | 'tbd' | 'external'
  claimIds: string[]
}

/**
 * Model Card §5 Rule 1: only models that actually produce output on
 * airlens-web today. Camera AI / MoodCast / TFT / sky segmentation are App
 * PRD territory with no route here and are deliberately absent.
 *
 * The Field Assistant used to be on that absent list too — it is not any
 * more: the chat worker went live on this site (SiteChrome mounts ChatWidget
 * on every page), so leaving it out would have understated what runs here.
 * It is listed with `nature: generated text` because, unlike the other
 * entries, it renders prose rather than a number — see the AI Disclaimer for
 * what that answer is and is not.
 *
 * The grid and the city forecast are other people's models. They are listed
 * because their output is most of what a visitor sees, with `operator` saying
 * who runs them: the public API already calls the grid "not AirLens ML", and
 * this card used to describe it as AirLens's own satellite model.
 */
export const DEPLOYED_MODELS: DeployedModelCardEntry[] = [
  {
    name: 'PM2.5 grid (GEFS-Aerosols)',
    operator: 'NOAA',
    usedAt: { label: 'Globe', href: '/globe' },
    nature: 'analysis / forecast',
    hfCardUrl: null,
    lastPublished: null,
    contentHash: null,
    status: 'external',
    claimIds: [],
  },
  {
    name: 'City PM2.5 forecast (CAMS, read through Open-Meteo)',
    operator: 'ECMWF, for Copernicus',
    usedAt: { label: 'Today', href: '/today' },
    nature: 'forecast',
    hfCardUrl: null,
    lastPublished: null,
    contentHash: null,
    status: 'external',
    claimIds: [],
  },
  {
    name: 'PM2.5 forecast range for some of the cities (TimesFM)',
    operator: 'AirLens',
    usedAt: { label: 'Insights', href: '/insights' },
    nature: 'forecast',
    hfCardUrl: null,
    lastPublished: null,
    contentHash: null,
    status: 'tbd',
    claimIds: ['conformal-quantile-interval-method'],
  },
  {
    name: 'Policy comparison (SDID)',
    operator: 'AirLens',
    usedAt: { label: 'Insights', href: '/insights' },
    nature: 'inferred / not a policy effect',
    hfCardUrl: null,
    lastPublished: null,
    contentHash: null,
    status: 'tbd',
    claimIds: ['sdid-requires-identification-diagnostics'],
  },
  {
    name: 'Field Assistant (gemma-4-26b-a4b-it)',
    operator: 'AirLens, on Cloudflare Workers AI',
    usedAt: { label: 'Chat (every page)', href: '/legal/ai-disclaimer' },
    nature: 'generated text / retrieval-grounded',
    hfCardUrl: null,
    lastPublished: null,
    contentHash: null,
    status: 'tbd',
    claimIds: [],
  },
]

export const MODEL_CARD_CLAIM_IDS = [
  ...new Set(DEPLOYED_MODELS.flatMap((model) => model.claimIds)),
]
