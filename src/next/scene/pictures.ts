/**
 * The landscapes behind the screens: footage of the city itself, or an AI-made scene that
 * shows no real place. A screen says which next to it (`Credit`, DESIGN.md §9-1).
 */
import { create } from 'zustand'
import type { Both } from '../lib/lang'
import hills from './pictures/hills.webp'
import hillsDepth from './pictures/hills-depth.webp'
import plain from './pictures/plain.webp'
import plainDepth from './pictures/plain-depth.webp'

export type PictureName = 'seoul' | 'tokyo' | 'hills' | 'plain'

interface Picture {
  /** The first frame of the film: nothing jumps when that comes. */
  src: string
  /** Same size as the picture. Red is how far away, green is sky, blue is walls. */
  depth: string
  /** The same view with what goes on in it, a few seconds that go round. */
  film: string
  /** Its width for a height of 1. */
  shape: number
  /** How far down the picture the skyline runs, 0 to 1. */
  ridge: number
  /** What a phone, which sees only a strip of it, keeps in the middle. */
  phoneFocus: number
  /** Where the sun stands, from 0 at the left end to 1. */
  sun: number
  /** Of footage: what it shows, and the page of who filmed it. */
  footage?: { shows: Both; page: string }
}

/**
 * Where the films are, and all that is made from footage: its licence lets us show it, but
 * not hand it out, as this public repository would (ATTRIBUTION.md). A name holds a hash of
 * what is in the file, so another version has another name.
 */
export const media = (name: string) => `https://media.airlens.cloud/${name}`

export const PICTURES: Record<PictureName, Picture> = {
  seoul: {
    src: media('seoul-abfce337.webp'),
    depth: media('seoul-depth-4b6b7d18.webp'),
    film: media('seoul-e35c0217.mp4'),
    shape: 1920 / 1120,
    ridge: 0.518,
    phoneFocus: 0.575,
    sun: -0.02,
    footage: {
      shows: ['Jongmyo and Bukhansan, Seoul', '서울 종묘와 북한산'],
      page: 'https://www.pexels.com/video/31758221/',
    },
  },
  tokyo: {
    src: media('tokyo-b7f9c350.webp'),
    depth: media('tokyo-depth-730490d0.webp'),
    film: media('tokyo-107f8761.mp4'),
    shape: 16 / 9,
    ridge: 0.625,
    phoneFocus: 0.3,
    sun: 0.5,
    footage: {
      shows: ['The skyline of Tokyo', '도쿄 도심'],
      page: 'https://www.pexels.com/video/35462656/',
    },
  },
  hills: {
    src: hills,
    depth: hillsDepth,
    film: media('hills-e6c89fa5.mp4'),
    shape: 16 / 9,
    ridge: 0.59,
    phoneFocus: 0.72,
    sun: 0,
  },
  plain: {
    src: plain,
    depth: plainDepth,
    film: media('plain-af91b645.mp4'),
    shape: 16 / 9,
    ridge: 0.6,
    phoneFocus: 0.5,
    sun: 0,
  },
}

/** Cities with footage, by the name the forecast uses, and the countries that it shows. */
const FILMED: Partial<Record<string, PictureName>> = {
  Seoul: 'seoul',
  KR: 'seoul',
  Tokyo: 'tokyo',
  JP: 'tokyo',
}

/** Cities with mountains on their skyline, by the names that the forecast and our stories use. */
export const HILLY: ReadonlySet<string> = new Set([
  'Almora',
  'Andong',
  'Andorra la Vella',
  'Auckland',
  'Bandar Seri Begawan',
  'Bern',
  'Busan',
  'Calgary',
  'Changwon',
  'Chengdu',
  'Cheongju',
  'Chongqing',
  'Chuncheon',
  'Daegu',
  'Daejeon',
  'Gwangju',
  'Hanoi',
  'Hong Kong',
  'Jeju',
  'Jeonju',
  'Kabul',
  'Los Angeles',
  'Mexico City',
  'Nairobi',
  'Rio de Janeiro',
  'Santiago',
  'Sarajevo',
  'Seoul',
  'Sofia',
  'Thimphu',
  'Tirana',
  'Ulsan',
  'Vancouver',
  'Yaoundé',
  'Yerevan',
])

/** Countries that are known for their mountains. */
const HILLY_COUNTRIES: ReadonlySet<string> = new Set(
  (
    'AD AF AL AM AT BA BG BI BO BT CH CL CO CR CY DO EC ES ET GE GR GT HN HR HT IR IS IT JM JO KE ' +
    'KG KR LA LB LI LS MA ME MK NI NO NP NZ PA PE PG RO RS RW SI SK SV SZ TJ TL TR UG YE ZA'
  ).split(' '),
)

/** Footage that did not come. */
const useLost = create<{ lost: PictureName[] }>(() => ({ lost: [] }))

/** An AI-made scene stands in for it from now on, on all screens. False if this is one. */
export function loseFootage(name: PictureName): boolean {
  if (!PICTURES[name].footage) return false
  useLost.setState(({ lost }) => ({ lost: [...lost, name] }))
  return true
}

/** The landscape for a city, or for a country by its code. */
export function usePicture(place = ''): PictureName {
  const lost = useLost((s) => s.lost)
  const filmed = FILMED[place]
  if (filmed && !lost.includes(filmed)) return filmed
  return HILLY.has(place) || HILLY_COUNTRIES.has(place) ? 'hills' : 'plain'
}
