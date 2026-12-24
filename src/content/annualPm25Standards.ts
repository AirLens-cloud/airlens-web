/**
 * What the law of a country says the yearly average of PM2.5 should be.
 *
 * Each was read in the official text, or in a copy of it, on the day in `checkedOn`, and only
 * there. The lists of such standards that go round, our own policy index among them, are
 * behind the law for many countries (China's has been 30 since March 2026, not 35). Some are
 * limits, some are targets or guidelines: the page gives the law by its own name. A country
 * is not here, and its page says so, where the text could not be read, a newer one may have
 * taken its place, or the value is for only a part of the country (England has 20, Scotland
 * an objective of 10).
 */
export interface AnnualPm25Standard {
  /** µg/m³. `null` where the law has none for a year of PM2.5. */
  pm25: number | null
  /** A lower one that is already decided, and the first year it counts.
      ponytail: it does not take over by itself; read the laws again before 2030. */
  next?: { pm25: number; from: number }
  /** It is one for all members of the EU. */
  eu?: boolean
  /** The law, decree or standard, as it calls itself. */
  law: string
  url: string
  /** YYYY-MM-DD. */
  checkedOn: string
}

const EU_MEMBERS = 'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'

const EU: Omit<AnnualPm25Standard, 'checkedOn'> = {
  pm25: 25,
  next: { pm25: 10, from: 2030 },
  eu: true,
  law: 'Directive (EU) 2024/2881',
  url: 'https://eur-lex.europa.eu/eli/dir/2024/2881/oj',
}

/** All were read on one day. One that is read again brings a day of its own. */
const CHECKED_ON = '2026-12-24'

const BY_COUNTRY: Record<string, Omit<AnnualPm25Standard, 'checkedOn'> & { checkedOn?: string }> = {
  ...Object.fromEntries(EU_MEMBERS.split(' ').map((code) => [code, EU])),
  AL: {
    pm25: 25,
    law: 'VKM nr. 352, datë 29.4.2015',
    url:
      'https://leap.unep.org/sites/default/files/national-legislation/2025-3-7/albania-decision-of-council-of-ministers-no-352-2015.pdf',
  },
  AR: {
    pm25: null,
    law: 'Ley N° 20.284',
    url: 'https://servicios.infoleg.gob.ar/infolegInternet/anexos/40000-44999/40167/norma.htm',
  },
  AU: {
    // Its goal of 7 from 2025 is not one of its standards (sections 6 and 8).
    pm25: 8,
    law: 'National Environment Protection (Ambient Air Quality) Measure',
    url: 'https://www.legislation.gov.au/F2007B01142/latest/text',
  },
  BD: {
    pm25: 35,
    law: 'বায়ুদূষণ (নিয়ন্ত্রণ) বিধিমালা, ২০২২',
    url:
      'https://leap.unep.org/sites/default/files/national-legislation/2025-3-7/bangladesh-sro-225.pdf',
  },
  BR: {
    pm25: 17,
    next: { pm25: 15, from: 2033 },
    law: 'Resolução CONAMA nº 506/2024',
    url: 'https://www.in.gov.br/web/dou/-/resolucao-n-506-de-5-de-julho-de-2024-570885907',
  },
  BT: {
    pm25: 40,
    law: 'Environmental Standards 2020',
    url: 'https://faolex.fao.org/docs/pdf/bhu210620.pdf',
  },
  CA: {
    pm25: 8.8,
    next: { pm25: 8, from: 2030 },
    law: 'Canadian Ambient Air Quality Standards',
    url: 'https://gazette.gc.ca/rp-pr/p1/2025/2025-08-09/html/notice-avis-eng.html',
  },
  CH: {
    pm25: 10,
    law: 'Luftreinhalte-Verordnung (SR 814.318.142.1), Anhang 7',
    url: 'https://www.fedlex.admin.ch/eli/cc/1986/208_208_208/de#annex_7',
  },
  CI: {
    pm25: 25,
    law: 'Décret n° 2017-125 du 22 février 2017',
    url: 'https://leap.unep.org/en/akn/ci/act/decree/2017/125/fra%402017-09-14',
  },
  CL: {
    pm25: 20,
    law: 'Decreto 12 de 2011, Ministerio del Medio Ambiente',
    url: 'https://www.bcn.cl/leychile/navegar?idNorma=1025202',
  },
  CM: {
    pm25: 10,
    law: 'Norme camerounaise NC 2856:2021',
    url:
      'https://leap.unep.org/sites/default/files/national-legislation/2025-3-7/cameroon-nc-2856.pdf',
  },
  CN: {
    pm25: 30,
    next: { pm25: 25, from: 2031 },
    law: '环境空气质量标准 (GB 3095—2026)',
    url:
      'https://www.mee.gov.cn/ywgz/fgbz/bz/bzwb/dqhjbh/dqhjzlbz/202602/W020260225340726552289.pdf',
  },
  CO: {
    pm25: 25,
    next: { pm25: 15, from: 2030 },
    law: 'Resolución 2254 de 2017',
    url: 'https://www.minambiente.gov.co/wp-content/uploads/2021/10/Resolucion-2254-de-2017.pdf',
  },
  CR: {
    pm25: 15,
    law: 'Decreto Ejecutivo N° 39951-S',
    url: 'https://faolex.fao.org/docs/pdf/cos162912.pdf',
  },
  DO: {
    pm25: 15,
    law: 'Reglamento Técnico Ambiental de Calidad del Aire',
    url:
      'https://ambiente.gob.do/wp/download/1746/reglamentos/293585/reglamento-tecnico-ambiental-calidad-del-aire-2.pdf',
  },
  EC: {
    pm25: 15,
    law: 'Acuerdo Ministerial N° 097-A, Anexo 4',
    url: 'https://faolex.fao.org/docs/pdf/ecu155133.pdf',
  },
  GE: {
    pm25: 25,
    law: 'ტექნიკური რეგლამენტი – ატმოსფერული ჰაერის ხარისხის სტანდარტების დამტკიცების შესახებ',
    url: 'https://matsne.gov.ge/ka/document/view/4277611',
  },
  GH: {
    pm25: null,
    law: 'GS 1236:2019',
    url:
      'https://leap.unep.org/sites/default/files/legislation/files/gh-act-ord-2019-1236-publication-document.pdf',
  },
  ID: {
    pm25: 15,
    law: 'Peraturan Pemerintah Nomor 22 Tahun 2021, Lampiran VII',
    url: 'https://peraturan.bpk.go.id/Details/161852/pp-no-22-tahun-2021',
  },
  IN: {
    pm25: 40,
    law: 'National Ambient Air Quality Standards, G.S.R. 826(E)',
    url: 'https://faolex.fao.org/docs/pdf/ind98217.pdf',
  },
  IS: {
    pm25: 20,
    law: 'Reglugerð nr. 920/2016',
    url: 'https://adverts.stjornartidindi.is/B_nr_920_2016.pdf',
  },
  JM: {
    pm25: 15,
    law:
      'Natural Resources Conservation (Ambient Air Quality Standards) (Amendment) Regulations, 2024',
    url: 'https://www.nepa.gov.jm/sites/default/files/2025-08/NRCA_JAAQS_amendment_2024.pdf',
  },
  JP: {
    pm25: 15,
    law: '微小粒子状物質による大気の汚染に係る環境基準について',
    url: 'https://www.env.go.jp/kijun/taiki.html',
  },
  KR: {
    pm25: 15,
    law: '환경정책기본법 시행령 별표 1',
    url: 'https://www.law.go.kr/법령별표서식/(환경정책기본법시행령,별표1)',
  },
  KW: {
    pm25: null,
    law: 'القرار رقم 8 لسنة 2017',
    url: 'https://faolex.fao.org/docs/pdf/kuw236655.pdf',
  },
  KZ: {
    pm25: null,
    law: 'Приказ № ҚР ДСМ-70 от 2 августа 2022 года',
    url: 'https://adilet.zan.kz/rus/docs/V2200029011',
  },
  LK: {
    pm25: 25,
    law: 'National Environmental (Ambient Air Quality) Regulations, 1994',
    url: 'https://faolex.fao.org/docs/pdf/srl90052.pdf',
  },
  MA: {
    pm25: 35,
    law: 'Décret n° 2-09-286, modifié par le décret n° 2-23-244',
    url:
      'https://adala.justice.gov.ma/api/uploads/2024/10/15/D%C3%A9cret%202.09.286%20fixant%20les%20normes%20de%20qualit%C3%A9%20de%20l%27air%20et%20les%20modalit%C3%A9s%20de%20surveillance%20de%20l%27air-1729001856624.pdf',
  },
  ME: {
    pm25: 20,
    law:
      'Uredba o utvrđivanju vrsta zagađujućih materija, graničnih vrijednosti i drugih standarda kvaliteta vazduha',
    url: 'https://faolex.fao.org/docs/pdf/mne139251.pdf',
  },
  MK: {
    pm25: 25,
    law:
      'Уредба за гранични вредности на нивоата и видовите на загадувачки супстанции во амбиентниот воздух',
    url:
      'https://leap.unep.org/en/akn/mk/act/regulations/2005/нивоа-и-видови-на-загадувачи-во-амбиенталниот-воздух/mkd%402017-12-15',
  },
  MX: {
    pm25: 10,
    law: 'NOM-025-SSA1-2021',
    url: 'https://sidof.segob.gob.mx/notas/docFuente/5633855',
  },
  MY: {
    pm25: 15,
    law: 'New Malaysia Ambient Air Quality Standard',
    url: 'https://www.doe.gov.my/wp-content/uploads/2021/10/Air-Quality-Standard-BI.pdf',
  },
  NG: {
    pm25: 20,
    law: 'National Environmental (Air Quality Control) Regulations, 2021',
    url: 'https://nesrea.gov.ng/laws-regulations/',
  },
  NO: {
    pm25: 10,
    law: 'Forurensningsforskriften § 7-9',
    url: 'https://lovdata.no/dokument/SF/forskrift/2004-06-01-931/KAPITTEL_3-1',
  },
  NP: {
    pm25: 25,
    law: 'वायु गुणस्तर सम्बन्धी राष्ट्रिय मापदण्ड, २०८२',
    url: 'https://doenv.gov.np/content/125/national-air-quality-standards--2082/',
  },
  NZ: {
    pm25: null,
    law:
      'Resource Management (National Environmental Standards for Air Quality) Regulations 2004',
    url: 'https://www.legislation.govt.nz/regulation/public/2004/0309/latest/whole.html',
  },
  OM: {
    pm25: null,
    law: 'القرار الوزاري رقم 41/2017',
    url: 'https://faolex.fao.org/docs/pdf/oma177643.pdf',
  },
  PA: {
    pm25: 15,
    law: 'Resolución N° 021 de 24 de enero de 2023',
    url:
      'https://www.gacetaoficial.gob.pa/storage/gacetas/2023/02/29713_B/GacetaNo_29713b_20230201.pdf',
  },
  PE: {
    pm25: 25,
    law: 'Decreto Supremo N° 003-2017-MINAM',
    url:
      'https://sinia.minam.gob.pe/sites/default/files/sinia/archivos/public/docs/ds-003-2017-minam.pdf',
  },
  PH: {
    pm25: 25,
    law: 'DENR Administrative Order No. 2020-14',
    url: 'https://air.emb.gov.ph/wp-content/uploads/2021/01/DAO-2020-14-PM-2.5-Signed.pdf',
  },
  PK: {
    pm25: 15,
    law: 'National Environmental Quality Standards for Ambient Air, S.R.O. 1062(I)/2010',
    url: 'https://faolex.fao.org/docs/pdf/pak206474.pdf',
  },
  PY: {
    pm25: 15,
    law: 'Resolución SEAM N° 259/15',
    url: 'https://faolex.fao.org/docs/pdf/par150910.pdf',
  },
  RS: {
    pm25: 25,
    law: 'Уредба о условима за мониторинг и захтевима квалитета ваздуха',
    url: 'https://faolex.fao.org/docs/pdf/srb195755.pdf',
  },
  RU: {
    pm25: 25,
    law: 'СанПиН 1.2.3685-21',
    url: 'https://faolex.fao.org/docs/pdf/rus215586.pdf',
  },
  SA: {
    pm25: 15,
    law: 'اللائحة التنفيذية لجودة الهواء',
    url:
      'https://leap.unep.org/sites/default/files/national-legislation/2025-3-7/executive-regulations-for-air-quality.pdf',
  },
  SG: {
    pm25: 12,
    law: 'Singapore Ambient Air Quality Targets',
    url: 'https://www.mse.gov.sg/policies/clean-air/',
  },
  SV: {
    pm25: 15,
    law: 'NSO 13.11.01:01',
    url: 'https://faolex.fao.org/docs/pdf/els49793.pdf',
  },
  TH: {
    pm25: 15,
    law:
      'ประกาศคณะกรรมการสิ่งแวดล้อมแห่งชาติ เรื่อง กำหนดมาตรฐานฝุ่นละอองขนาดไม่เกิน ๒.๕ ไมครอน ในบรรยากาศโดยทั่วไป',
    url: 'https://ratchakitcha.soc.go.th/documents/17214392.pdf',
  },
  TN: {
    pm25: 20,
    law: 'Décret gouvernemental n° 2018-447 du 18 mai 2018',
    url: 'https://faolex.fao.org/docs/pdf/Tun181274.pdf',
  },
  TR: {
    pm25: null,
    law: 'Hava Kalitesi Değerlendirme ve Yönetimi Yönetmeliği',
    url: 'https://www.resmigazete.gov.tr/eskiler/2008/06/20080606-6.htm',
  },
  TT: {
    pm25: 15,
    law: 'Air Pollution Rules, 2014',
    url: 'https://faolex.fao.org/docs/pdf/tri229207.pdf',
  },
  TW: {
    pm25: 12,
    law: '空氣品質標準',
    url: 'https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=O0020007',
  },
  UA: {
    pm25: 25,
    law: 'Постанова КМУ № 827 від 14 серпня 2019 р.',
    url: 'https://zakon.rada.gov.ua/laws/show/827-2019-%D0%BF',
  },
  UG: {
    pm25: 25,
    law: 'The National Environment (Air Quality Standards) Regulations, 2024',
    url: 'https://faolex.fao.org/docs/pdf/uga238009.pdf',
  },
  US: {
    pm25: 9,
    law: '40 CFR § 50.20',
    url: 'https://www.ecfr.gov/current/title-40/section-50.20',
  },
  UY: {
    pm25: 15,
    law: 'Decreto N° 135/021',
    url: 'https://medios.presidencia.gub.uy/legal/2021/decretos/05/mamb_29.pdf',
  },
  UZ: {
    pm25: 35,
    law: '0053-23-son SanQvaN',
    url: 'https://lex.uz/docs/-6676993',
  },
  VN: {
    pm25: 25,
    law: 'QCVN 05:2023/BTNMT',
    url:
      'https://www.ppd.gov.vn/FileUpload/Documents/Thanh%20tra/2023/23.05.31_01_2023_TT-BTNMT_559212.pdf',
  },
  ZA: {
    pm25: 20,
    next: { pm25: 15, from: 2030 },
    law: 'Government Notice 486 of 29 June 2012',
    url: 'https://www.gov.za/sites/default/files/gcis_document/201409/35463gon486.pdf',
  },
  ZM: {
    pm25: 15,
    law: 'The Environmental Management (Licensing) Regulations, 2013',
    url: 'https://faolex.fao.org/docs/pdf/zam151531.pdf',
  },
}

/** The standard that holds in a country, or null where we have not read one. */
export function annualPm25Standard(countryCode: string): AnnualPm25Standard | null {
  const standard = BY_COUNTRY[countryCode.toUpperCase()]
  return standard ? { checkedOn: CHECKED_ON, ...standard } : null
}
