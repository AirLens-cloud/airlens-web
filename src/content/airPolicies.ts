/**
 * One policy on air for each country where we could confirm one.
 *
 * On 24 December 2026 each was read in the text of the law or plan, or where a government or
 * a body of the United Nations announces it: what it is called, the year it began, and that
 * it is for the whole country. A plan begins when it is adopted, a law when it comes into
 * force. Left out are standards (`annualPm25Standards.ts` has them), laws on the environment
 * in general, and what holds in some regions only. Our own policy index is no source for
 * this: many of its entries have another year, are of one region, or could not be found.
 *
 * It does not say what a policy did. The estimates of that in `insights-data/policy-impact`
 * set a country against a blend of others that are nothing like it, and the same calculation
 * for countries near it gives changes of the same size (DESIGN.md §9-1-14).
 */
export interface AirPolicy {
  name: string
  nameKo: string
  /** The year it began. */
  from: number
  url: string
}

/** What a member of the EU has to have under Directive (EU) 2016/2284. */
const PROGRAMME = {
  name: 'National Air Pollution Control Programme',
  nameKo: '국가 대기오염 관리 프로그램',
}

const BY_COUNTRY: Record<string, AirPolicy> = {
  BG: {
    name: 'National Programme for Improvement of Ambient Air Quality 2018–2024',
    nameKo: '대기질 개선 국가 프로그램 2018~2024',
    from: 2019,
    url: 'https://www.moew.government.bg/static/media/ups/tiny/Air_new/Otchet%20NPPKAV_2019-2022.pdf',
  },
  CI: {
    name: 'National Action Plan to Reduce Short-Lived Climate Pollutants',
    nameKo: '단기체류 기후변화 유발물질 저감 국가 행동계획',
    from: 2019,
    url:
      'https://www.ccacoalition.org/news/cote-divoire-endorses-national-short-lived-climate-pollutant-action-plan-improve-air-quality-and-mitigate-climate-change',
  },
  CM: {
    name: 'Decree 2011/2582/PM on the protection of the atmosphere',
    nameKo: '대기 보호에 관한 시행령 2011/2582/PM',
    from: 2011,
    url: 'https://faolex.fao.org/docs/pdf/cmr195746.pdf',
  },
  CN: {
    name: 'Air Pollution Prevention and Control Action Plan',
    nameKo: '대기오염방지 행동계획',
    from: 2013,
    url: 'https://www.gov.cn/zhengce/content/2013-09/13/content_4561.htm',
  },
  CZ: {
    name: 'National Emission Reduction Programme, 2019 update',
    nameKo: '국가 배출 저감 프로그램(2019년 개정)',
    from: 2019,
    url: 'https://mzp.gov.cz/system/files/2024-11/usneseni_2019_917.pdf',
  },
  DE: {
    ...PROGRAMME,
    from: 2019,
    url: 'https://circabc.europa.eu/rest/download/3e16371b-0d0c-4628-9915-74fd7352e4be?guest=true',
  },
  DK: {
    ...PROGRAMME,
    from: 2019,
    url: 'https://circabc.europa.eu/rest/download/20c92939-d91e-40e3-b7f2-86361a5233fd?guest=true',
  },
  ES: {
    name: 'National Air Quality Plan 2017–2019 (Plan Aire II)',
    nameKo: '국가 대기질 계획 2017~2019(Plan Aire II)',
    from: 2017,
    url:
      'https://www.lamoncloa.gob.es/consejodeministros/referencias/paginas/2017/refc20171215.aspx',
  },
  FI: {
    name: 'National Air Pollution Control Programme 2030',
    nameKo: '국가 대기오염 관리 프로그램 2030',
    from: 2019,
    url: 'https://circabc.europa.eu/rest/download/3a8ca03c-bf51-4ea1-a209-9bf03560bdea?guest=true',
  },
  GR: {
    ...PROGRAMME,
    from: 2021,
    url: 'https://circabc.europa.eu/rest/download/bccabf2f-9776-4c53-a15e-4cde739f54ba?guest=true',
  },
  HR: {
    name: 'Air Protection Act',
    nameKo: '대기보호법',
    from: 2020,
    url: 'https://narodne-novine.nn.hr/clanci/sluzbeni/2019_12_127_2553.html',
  },
  HU: {
    ...PROGRAMME,
    from: 2020,
    url: 'https://circabc.europa.eu/rest/download/7e506ab3-95e2-4f98-ad3b-4dca89c56e88?guest=true',
  },
  IE: {
    name: 'Clean Air Strategy for Ireland',
    nameKo: '아일랜드 청정대기 전략',
    from: 2023,
    url: 'https://assets.gov.ie/255392/efe212df-d9a7-4831-a887-bea2703e2c64.pdf',
  },
  IL: {
    name: 'Clean Air Law',
    nameKo: '청정대기법',
    from: 2011,
    url: 'https://leap.unep.org/en/akn/il/act/2008/752/eng%402008-07-31',
  },
  IN: {
    name: 'National Clean Air Programme',
    nameKo: '국가 청정대기 프로그램',
    from: 2019,
    url: 'https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=1559384',
  },
  IR: {
    name: 'Clean Air Law',
    nameKo: '청정대기법',
    from: 2017,
    url: 'https://faolex.fao.org/docs/pdf/IRA182168.pdf',
  },
  IT: {
    ...PROGRAMME,
    from: 2021,
    url: 'https://www.gazzettaufficiale.it/eli/gu/2022/02/14/37/sg/pdf',
  },
  JM: {
    name: 'Natural Resources Conservation Authority (Air Quality) Regulations',
    nameKo: '자연자원보전청(대기질) 규정',
    from: 2006,
    url:
      'https://websitearchive2020.nepa.gov.jm/new/services_products/subsites/air_quality/docs/nrca_air_quality_regulations_august_2006.pdf',
  },
  KR: {
    name: 'Special Act on the Reduction and Management of Fine Dust',
    nameKo: '미세먼지 저감 및 관리에 관한 특별법',
    from: 2019,
    url: 'https://www.law.go.kr/법령/미세먼지저감및관리에관한특별법',
  },
  LT: {
    name: 'Law on Ambient Air Protection',
    nameKo: '대기보호법',
    from: 1999,
    url:
      'https://leap.unep.org/en/countries/lt/national-legislation/law-no-xiii-322-amending-law-no-viii-1392-protection-atmospheric',
  },
  MA: {
    name: 'Law 13-03 on the fight against air pollution',
    nameKo: '대기오염 방지에 관한 법률 13-03',
    from: 2003,
    url:
      'https://adala.justice.gov.ma/api/uploads/2024/04/30/la%20lutte%20contre%20la%20pollution%20de%20l%27air-1714463870018.pdf',
  },
  ME: {
    name: 'Law on Air Protection',
    nameKo: '대기보호법',
    from: 2010,
    url: 'https://wapi.gov.me/download/2039efa0-8141-46d3-b576-c0e0d89e7497?version=1.0',
  },
  MK: {
    name: 'Law on Ambient Air Quality',
    nameKo: '대기질법',
    from: 2004,
    url: 'https://leap.unep.org/en/countries/mk/national-legislation/law-ambient-air-quality',
  },
  MN: {
    name: 'National Programme on Reducing Air and Environmental Pollution',
    nameKo: '대기·환경오염 저감 국가 프로그램',
    from: 2017,
    url: 'https://legalinfo.mn/mn/detail/12588',
  },
  MV: {
    name: 'National Action Plan on Air Pollutants',
    nameKo: '대기오염물질 국가 행동계획',
    from: 2019,
    url:
      'https://www.ccacoalition.org/news/maldives-first-national-action-plan-air-pollutants-highlights-local-air-pollution-benefits-climate-action',
  },
  NL: {
    name: 'Clean Air Agreement',
    nameKo: '청정대기 협약',
    from: 2020,
    url: 'https://open.overheid.nl/documenten/ronl-ff5c8087-200a-4aa4-b76e-dac3b5c408fd/pdf',
  },
  PT: {
    name: 'National Air Strategy (ENAR 2020)',
    nameKo: '국가 대기 전략(ENAR 2020)',
    from: 2016,
    url: 'https://files.dre.pt/1s/2016/08/16400/0294002960.pdf',
  },
  SK: {
    name: 'National Emission Reduction Programme',
    nameKo: '국가 배출 저감 프로그램',
    from: 2020,
    url: 'https://minzp.sk/ovzdusie/ochrana-ovzdusia/strategia-ochrany-ovzdusia/',
  },
  VN: {
    name: 'National Plan on Air Quality Management 2021–2025',
    nameKo: '대기질 관리 국가계획 2021~2025',
    from: 2021,
    url:
      'https://moit.gov.vn/bao-ve-moi-truong/ke-hoach-quoc-gia-ve-quan-ly-chat-luong-moi-truong-khong-khi-giai-doan-2021-2025.html',
  },
  ZA: {
    name: 'National Environmental Management: Air Quality Act',
    nameKo: '국가 환경관리: 대기질법',
    from: 2005,
    url: 'https://www.gov.za/documents/national-environment-management-air-quality-act',
  },
}

/** The policy we confirmed for a country, or null. */
export const airPolicy = (countryCode: string): AirPolicy | null =>
  BY_COUNTRY[countryCode.toUpperCase()] ?? null
