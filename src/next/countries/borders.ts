/**
 * The countries that lie next to each country of the record, for the lines that are drawn
 * together.
 *
 * Those it shares a border with, the ones with the most people first. Where these are fewer
 * than three, the nearest others within 450 km are added, or up to two within 1,000 km.
 * Canada, Mauritius and New Zealand have no more than one. Measured on the public-domain maps
 * of Natural Earth (1:50m). By hand, Australia got New Zealand too, and the United States got
 * Cuba in place of Russia, which is near to them in the Bering Strait only.
 */
const NEXT_TO: Record<string, string> = {
  AD: 'FR ES', AE: 'SA OM QA', AF: 'CN PK IR UZ TJ TM', AL: 'GR MK ME', AM: 'TR IR AZ GE',
  AO: 'CD ZM CG NA', AR: 'BR CL BO PY UY', AT: 'DE IT CZ HU CH SK SI', AU: 'ID PG NZ',
  AZ: 'RU TR IR GE AM', BA: 'RS HR ME', BD: 'IN MM NP', BE: 'DE FR NL LU',
  BF: 'GH CI NE ML BJ TG', BG: 'TR RO GR RS MK', BH: 'SA QA AE', BI: 'CD TZ RW',
  BJ: 'NG NE BF TG', BN: 'MY ID PH', BO: 'BR AR PE CL PY', BR: 'CO AR PE VE BO PY UY GY SR',
  BT: 'CN IN BD', BW: 'ZA ZM ZW NA', BY: 'RU UA PL LT LV', CA: 'US',
  CD: 'TZ UG AO ZM RW BI SS CG CF', CF: 'CD SD CM TD SS CG', CG: 'CD AO CM CF GA',
  CH: 'DE FR IT AT', CI: 'GH BF ML GN LR', CL: 'AR PE BO', CM: 'NG TD CG CF GA GQ',
  CN: 'IN PK RU VN MM AF NP KZ TJ LA KG MN BT', CO: 'BR PE VE EC PA', CR: 'NI PA HN',
  CU: 'HT JM US', CY: 'TR SY LB', CZ: 'DE PL AT SK', DE: 'FR PL NL BE CZ AT CH DK LU',
  DJ: 'ET ER YE', DK: 'DE SE PL', DO: 'HT CU', DZ: 'MA NE ML TN LY MR', EC: 'CO PE',
  EE: 'RU LV FI', EG: 'SD IL LY', ER: 'ET SD DJ', ES: 'FR PT AD', ET: 'KE SD SS ER DJ',
  FI: 'RU SE NO', FR: 'DE IT ES BE CH LU AD', GA: 'CM CG GQ', GB: 'IE FR BE', GE: 'RU TR AZ AM',
  GH: 'CI BF TG', GM: 'SN GW GN', GN: 'CI ML SN SL LR GW', GQ: 'CM GA NG', GR: 'TR BG AL MK',
  GT: 'MX HN SV', GW: 'SN GN GM', GY: 'BR VE SR', HN: 'GT NI SV', HR: 'HU RS BA SI ME',
  HT: 'DO CU JM', HU: 'UA RO AT RS SK HR SI', ID: 'MY PG SG', IE: 'GB FR', IL: 'EG SY JO LB',
  IN: 'CN PK BD MM NP BT', IQ: 'TR IR SA SY JO KW', IR: 'PK TR IQ AF AZ TM AM', IS: 'NO GB',
  IT: 'FR AT CH SI', JM: 'CU HT', JO: 'IQ SA SY IL', JP: 'RU KR CN', KE: 'ET TZ UG SS',
  KG: 'CN UZ KZ TJ', KH: 'VN TH LA', KM: 'MZ TZ MG', KR: 'JP CN', KW: 'IQ SA IR',
  KZ: 'CN RU UZ KG TM', LA: 'CN VN TH MM KH', LB: 'SY IL JO', LK: 'IN MV', LR: 'CI GN SL',
  LS: 'ZA SZ MZ', LT: 'RU PL BY LV', LU: 'DE FR BE', LV: 'RU BY LT EE', LY: 'EG DZ SD NE TD TN',
  MA: 'DZ MR ES', ME: 'RS HR BA AL', MG: 'KM MZ', MK: 'GR BG RS AL', ML: 'DZ CI NE BF SN GN MR',
  MM: 'CN IN BD TH LA', MN: 'CN RU KZ', MR: 'DZ MA ML SN', MT: 'IT TN LY', MU: 'MG',
  MV: 'IN LK', MW: 'TZ MZ ZM', MX: 'US GT HN', MY: 'ID TH SG BN', MZ: 'TZ ZA MW ZM ZW SZ',
  NA: 'ZA AO ZM ZW BW', NE: 'NG DZ BF ML TD BJ LY', NG: 'CM NE TD BJ', NI: 'HN CR SV',
  NL: 'DE BE FR', NO: 'RU SE FI', NP: 'CN IN BD', NZ: 'AU', OM: 'SA YE AE', PA: 'CO CR NI',
  PE: 'BR CO CL EC BO', PG: 'ID AU', PH: 'MY ID BN', PK: 'CN IN IR AF',
  PL: 'RU DE UA CZ BY SK LT', PT: 'ES MA FR', PY: 'BR AR BO', QA: 'SA BH AE', RO: 'UA HU BG RS',
  RS: 'RO HU BG HR BA MK ME', RU: 'CN UA PL KZ AZ BY FI NO GE MN LT LV EE', RW: 'CD TZ UG BI',
  SA: 'IQ YE JO AE OM KW QA', SD: 'ET EG TD SS LY ER CF', SE: 'FI NO DK', SG: 'MY ID',
  SI: 'IT HU AT HR', SK: 'UA PL CZ HU AT', SL: 'GN LR CI', SN: 'ML GN MR GM GW', SR: 'BR GY VE',
  SS: 'ET CD KE UG SD CF', SV: 'GT HN NI', SY: 'TR IQ JO IL LB', SZ: 'ZA MZ LS',
  TD: 'NG SD CM NE LY CF', TG: 'GH BF BJ', TH: 'MM MY KH LA', TJ: 'CN AF UZ KG',
  TM: 'IR AF UZ KZ', TN: 'DZ LY IT', TR: 'IR IQ SY GR AZ BG GE AM', TT: 'VE GY',
  TZ: 'CD KE UG MZ MW ZM RW BI', UA: 'RU PL RO HU BY SK', UG: 'CD TZ KE RW SS', US: 'MX CA CU',
  UY: 'BR AR PY', UZ: 'AF KZ TJ KG TM', VE: 'BR CO GY', VN: 'CN KH LA', YE: 'SA OM DJ',
  ZA: 'MZ ZW NA BW LS SZ', ZM: 'CD TZ AO MZ MW ZW NA BW', ZW: 'ZA MZ ZM NA BW',
}

export const neighborsOf = (code: string): string[] => NEXT_TO[code]?.split(' ') ?? []
