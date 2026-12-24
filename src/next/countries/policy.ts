/** What the published estimates say of the policies of a country, for the list of them all. */
import { attReliability } from '../../api/policy'
import type { PolicySummary } from '../../types/policy'

/** The estimates that passed every check (DESIGN.md §9-1-14). The summary of them all does not
    tell: this was read from the file of each country, and is true of one edition only. */
const PASSED = {
  edition: '2026-08-26T12:47:24.859234+00:00',
  countries: ['AT', 'BE', 'CH', 'RS', 'RU'],
}

/** Whether these are the estimates whose checks we have read. */
export const areRead = ({ generatedAt }: PolicySummary): boolean => generatedAt === PASSED.edition

/** Whether policies can be credited with a change of the yearly average, and with how much
    of one (µg/m³). */
export type Verdict =
  | { is: 'not-estimated' | 'unclear' }
  /** `unread`: whether it passed the checks stands only in the file of the country. */
  | { is: 'passed' | 'unproven' | 'unread'; change: number }

export function judge(summary: PolicySummary, code: string): Verdict {
  const row = summary.countries.find(({ countryCode }) => countryCode === code)
  // An estimate from another record does not go with the averages of this one.
  if (!row || row.att === null || !row.panelSource?.startsWith('acag')) return { is: 'not-estimated' }
  if (attReliability(row) !== 'reliable') return { is: 'unclear' }
  const passed = PASSED.countries.includes(code) ? 'passed' : 'unproven'
  return { is: areRead(summary) ? passed : 'unread', change: row.att }
}
