import {
  adviseOn,
  known,
  LEVEL_NAMES,
  MODEL_NAMES,
  writeValue,
  type Estimate,
  type Estimates,
  type Model,
} from '../lib/air'
import { useT, type Both } from '../lib/lang'
import { particle, whereIs } from '../lib/place'
import './advice.css'

type Level = Estimate['tier']

const NOTHING: Both = ['No particular precautions needed.', '특별히 조심할 것은 없습니다.']

/** General guidance: offers to most people, plainer words to those the air can harm. */
const FOR_MOST: Record<Level, Both> = {
  good: NOTHING,
  moderate: [
    'If you are unusually sensitive, watch how you feel during long outdoor activity.',
    '유난히 민감하다면 오래 밖에서 활동할 때 몸 상태를 살피세요.',
  ],
  usg: [
    'Consider shortening long or heavy exertion outdoors.',
    '밖에서 오래 또는 격하게 움직이는 일은 줄이는 편이 좋습니다.',
  ],
  unhealthy: [
    'Consider limiting outdoor exertion and keeping windows closed.',
    '바깥 활동을 줄이고 창문을 닫아 두는 편이 좋습니다.',
  ],
  'very-unhealthy': [
    'Consider moving outdoor plans indoors where possible.',
    '바깥 일정은 되도록 실내로 옮기는 편이 좋습니다.',
  ],
  hazardous: ['Consider avoiding outdoor exposure entirely.', '바깥 활동은 하지 않는 편이 좋습니다.'],
  unknown: ['', ''],
}

const FOR_SENSITIVE: Record<Level, Both> = {
  good: NOTHING,
  moderate: [
    'Watch for coughing or shortness of breath during long outdoor activity.',
    '오래 밖에 있을 때 기침이나 숨참이 있는지 살피세요.',
  ],
  usg: [
    'Limit long or heavy exertion outdoors.',
    '밖에서 오래 또는 격하게 움직이는 일을 줄이세요.',
  ],
  unhealthy: [
    'Limit outdoor exertion. Consider a mask outdoors.',
    '바깥 활동을 줄이고, 나갈 때는 마스크를 고려하세요.',
  ],
  'very-unhealthy': [
    'Avoid outdoor exertion. Stay indoors where possible.',
    '바깥에서 힘쓰는 일을 피하고 되도록 실내에 머무세요.',
  ],
  hazardous: ['Stay indoors and avoid outdoor exposure.', '실내에 머물고 바깥 노출을 피하세요.'],
  unknown: ['', ''],
}

/** What the air is like if someone is right. */
interface Case {
  level: Level
  if: Both
}

/** One, or one for each model where they put the air on different levels. An old value
    has none: it would be about another day. */
function casesOf(said: Estimates): Case[] {
  const fresh = (['analysis', 'forecast'] as Model[]).flatMap((model) => {
    const estimate = known(said[model])
    if (!estimate || estimate.stale) return []
    const [name, nameKo] = MODEL_NAMES[model]
    return [{ level: estimate.tier, value: writeValue(estimate.pm25), name: name.toLowerCase(), nameKo }]
  })
  const [first, second] = fresh
  if (second && first.level === second.level) {
    const both = `${first.value}, ${second.value}`
    return [
      { level: first.level, if: [`Both models are on this level: ${both}`, `두 모델의 등급이 같습니다: ${both}`] },
    ]
  }
  return fresh.map(({ level, value, name, nameKo }) => ({
    level,
    if: second
      ? [`If the ${name} is right, ${value}`, `${nameKo}${particle(nameKo, '이', '가')} 맞다면, ${value}`]
      : [`Going by the ${name}, ${value}`, `${nameKo}${particle(nameKo, '으로', '로')} 보면, ${value}`],
  }))
}

/** What to do about the values, said twice where they do not lead to the same. */
export default function Advice({ said, city }: { said: Estimates; city: Both | null }) {
  const t = useT()
  const [where, whereKo] = whereIs(city)
  const cases = casesOf(said)
  // The value that is off the scale may be the right one.
  const off = said.analysis === 'beyond-scale' && known(said.forecast)
  if (cases.length === 0 && !off) return null

  const two = cases.length > 1
  return (
    <section className="nx-advice">
      <div className="nx-wrap nx-section">
        <h2>
          {two
            ? t('Two values, two answers', '값이 둘이라 답도 둘입니다')
            : t(`What to do ${where} now`, `지금 ${whereKo}에서는`)}
        </h2>
        {off ? (
          <p className="nx-lead">{t(...adviseOn(off, 'beyond-scale'))}</p>
        ) : (
          <>
            {two && (
              <p className="nx-lead">
                {t(
                  'The two models put the air on different levels. To be careful, go by the higher one.',
                  '두 모델이 공기를 서로 다른 등급으로 봅니다. 조심하려면 높은 쪽을 따르세요.',
                )}
              </p>
            )}
            <div className="nx-advice-cases">
              {cases.map(({ level, if: when }) => (
                <article key={level}>
                  <p>{t(...when)}</p>
                  <h3 className="nx-level" data-level={level}>
                    {t(...LEVEL_NAMES[level])}
                  </h3>
                  <dl>
                    <dt>{t('Most people', '대부분의 사람')}</dt>
                    <dd>{t(...FOR_MOST[level])}</dd>
                    <dt>
                      {t(
                        'Children, older adults, heart or lung conditions',
                        '어린이·고령자·심장이나 폐가 약한 사람',
                      )}
                    </dt>
                    <dd>{t(...FOR_SENSITIVE[level])}</dd>
                  </dl>
                </article>
              ))}
            </div>
          </>
        )}
        <p className="nx-advice-note">
          {t('General guidance, not medical advice.', '일반 안내이며 의학적 조언이 아닙니다.')}
        </p>
      </div>
    </section>
  )
}
