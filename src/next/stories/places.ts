/** The places that our stories are about. The feed does not tell. */
import type { Spot } from '../lib/analysis'
import type { Both } from '../lib/lang'
import { cityName } from '../lib/place'

/** The story that is about smoke, wherever that is. */
export const SMOKY = 'wildfire-smoke-and-heat-are-testing-the-limits-of-air-quality-progress'

export interface Place extends Spot {
  name: Both
  /** One of the cities that we follow: it has a forecast, and a day to open. */
  followed: boolean
  /** How the air there now is not what the story is about. */
  note: Both
}

const followed = (name: string, lat: number, lon: number, note: Both): Place => ({
  name: cityName(name),
  lat,
  lon,
  followed: true,
  note,
})

const london = (note: Both) => followed('London', 51.5074, -0.1278, note)

export const PLACES: Partial<Record<string, Place>> = {
  'indias-heat-and-pm2-5-need-to-be-read-as-one-health-signal': followed('Delhi', 28.7041, 77.1025, [
    'The story is about all of India, and this is one of its cities.',
    '글은 인도 전체를 다루고, 이 값은 그중 한 도시의 것입니다.',
  ]),
  'dhakas-waste-to-energy-plan-makes-air-monitoring-the-central-question': followed(
    'Dhaka',
    23.8103,
    90.4125,
    [
      'When the story was written, the plant was still a plan.',
      '글을 쓸 때 발전소는 아직 계획이었습니다.',
    ],
  ),
  // The villager who speaks in the story lives in this district.
  'uttarakhands-fire-season-is-also-an-air-exposure-problem': {
    name: ['Almora', '알모라'],
    lat: 29.6,
    lon: 79.66,
    followed: false,
    note: [
      'The fire season there usually starts in mid-March.',
      '그곳의 산불 철은 보통 3월 중순에 시작합니다.',
    ],
  },
  'camden-towns-27-no2-fall-is-a-useful-signal-not-a-borough-wide-verdict': london([
    'This is PM2.5 across London. The story is about NO₂ on one street.',
    '런던 전체의 PM2.5입니다. 글은 한 거리의 이산화질소(NO₂)를 다룹니다.',
  ]),
  // The seat of the university that led the study. The story does not name the villages.
  'bangladeshs-kitchen-air-question-is-larger-than-the-fuel-on-the-stove': {
    name: ['Mymensingh', '마이멘싱'],
    lat: 24.75,
    lon: 90.4,
    followed: false,
    note: [
      'This is the air outdoors in the city of the university that led the study. The report has no number for the kitchens.',
      '연구를 이끈 대학이 있는 도시의 바깥 공기입니다. 보도에는 부엌의 농도가 없습니다.',
    ],
  },
  'london-ulez-linked-to-improved-lung-growth-in-children': london([
    'This is London now. The study followed children for years.',
    '지금 런던의 값입니다. 연구는 아이들을 여러 해 동안 살폈습니다.',
  ]),
}
