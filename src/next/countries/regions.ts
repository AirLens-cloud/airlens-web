/** The parts of the world that the list of countries can be narrowed to. */
import type { Both } from '../lib/lang'

const COUNTRIES = {
  africa:
    'AO BF BI BJ BW CD CF CG CI CM DJ DZ EG ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RW SD SL SN SO SS SZ TD TG TN TZ UG ZA ZM ZW',
  americas: 'AR BO BR CA CL CO CR CU DO EC GT GY HN HT JM MX NI PA PE PY SR SV TT US UY VE',
  asia: 'AF AM AZ BD BN BT CN GE ID IN JP KG KH KP KR KZ LA LK MM MN MV MY NP PH PK SG TH TJ TL TM TW UZ VN',
  europe:
    'AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LT LU LV MD ME MK MT NL NO PL PT RO RS RU SE SI SK UA XK',
  mideast: 'AE BH IL IQ IR JO KW LB OM PS QA SA SY TR YE',
  oceania: 'AU NZ PG',
}

export type Region = keyof typeof COUNTRIES

export const REGIONS: [region: Region, name: Both][] = [
  ['africa', ['Africa', '아프리카']],
  ['americas', ['Americas', '아메리카']],
  ['asia', ['Asia', '아시아']],
  ['europe', ['Europe', '유럽']],
  ['mideast', ['Middle East', '중동']],
  ['oceania', ['Oceania', '오세아니아']],
]

export const countriesOf = (region: Region): string[] => COUNTRIES[region].split(' ')
