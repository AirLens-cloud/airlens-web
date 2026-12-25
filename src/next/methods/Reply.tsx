import { useT } from '../lib/lang'
import { SCREEN_NAMES } from '../routes'
import Marked, { type LinkProps } from '../shell/Marked'
import { entryAt, langOf, leadOf } from './markup'

function Lead({ name: given, to }: LinkProps) {
  const t = useT()
  // The model likes to write the address behind a name, or in the place of one.
  const name = given.replace(`(${to})`, '').trim()
  const lead = leadOf(to)
  if (!lead) return name
  const own = entryAt(lead.to) ?? SCREEN_NAMES[lead.screen]
  return <a href={lead.to}>{name && name !== to ? name : t(...own)}</a>
}

/** What the assistant wrote, whole or as far as it has come. */
export default function Reply({ text }: { text: string }) {
  return <Marked text={text} lang={langOf(text)} Link={Lead} />
}
