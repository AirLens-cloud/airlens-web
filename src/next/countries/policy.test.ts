import { expect, it } from 'vitest'
import type { PolicySummary, PolicySummaryRow } from '../../types/policy'
import { judge } from './policy'

const row = (countryCode: string, more: Partial<PolicySummaryRow> = {}): PolicySummaryRow => ({
  countryCode,
  att: -3.4,
  ci_low: -5,
  ci_high: -1.8,
  p_value: 0.01,
  significant: true,
  status: 'ok',
  treatmentYear: 2010,
  panelSource: 'acag_v6_ground_cal',
  fitScore: 90,
  hasCrossCheck: true,
  ...more,
})

const summary = (...countries: PolicySummaryRow[]): PolicySummary => ({
  generatedAt: '2026-08-26T12:47:24.859234+00:00',
  count: countries.length,
  countries,
})

it.each(['AT', 'BE', 'CH', 'RS', 'RU'])('says that the estimate of %s passed every check', (code) => {
  expect(judge(summary(row('KR'), row(code)), code)).toEqual({ is: 'passed', change: -3.4 })
})

it.each([
  ['it did not move like similar countries before the policy', ['CZ', 'HU', 'PL']],
  ['a start date that is made up shows a change as well', ['DE', 'FR', 'JP']],
  ['other data point the other way', ['CI', 'ES', 'GB', 'UY']],
  ['there were too few years before the policy to check anything', ['OM']],
])('does not say so when %s', (_, codes) => {
  const all = summary(...codes.map((code) => row(code, { att: -6 })))
  for (const code of codes) expect(judge(all, code)).toEqual({ is: 'unproven', change: -6 })
})

it('leaves it to the page of the country once the estimates are new ones', () => {
  for (const generatedAt of ['2027-08-26T00:00:00+00:00', null]) {
    const all = { ...summary(row('BE'), row('PL')), generatedAt }
    expect(judge(all, 'BE')).toEqual({ is: 'unread', change: -3.4 })
    expect(judge(all, 'PL')).toEqual({ is: 'unread', change: -3.4 })
  }
})

it.each([
  ['it is not significant', { significant: false }],
  ['it could as well be none', { ci_high: 0.2 }],
  ['it is too large to be true', { att: -31, ci_low: -40, ci_high: -25 }],
])('sees no clear effect when %s, whatever it passed', (_, more) => {
  expect(judge(summary(row('BE', more)), 'BE')).toEqual({ is: 'unclear' })
})

it.each([
  ['there is none', summary(row('PL'))],
  ['no other countries could be set against it', summary(row('BE', { att: null, status: 'insufficient_controls' }))],
  ['it was made with another record', summary(row('BE', { panelSource: 'cams_eac4' }))],
  ['it does not say with which record it was made', summary(row('BE', { panelSource: null }))],
])('has no estimate when %s', (_, all) => {
  expect(judge(all, 'BE')).toEqual({ is: 'not-estimated' })
})
