/**
 * The landscapes behind the screens. Both are AI-made and show no real place;
 * a screen that uses one says so next to it (DESIGN.md §9-1).
 */
import hills from './pictures/hills.webp'
import hillsDepth from './pictures/hills-depth.webp'
import plain from './pictures/plain.webp'
import plainDepth from './pictures/plain-depth.webp'

export type PictureName = 'hills' | 'plain'

interface Picture {
  src: string
  /** Same size as the picture. Red is how far away, green is sky, blue is walls. */
  depth: string
  /** How far down the picture the skyline runs, 0 to 1. */
  ridge: number
  /** What a phone, which sees only a strip of it, keeps in the middle. */
  phoneFocus: number
}

export const PICTURES: Record<PictureName, Picture> = {
  hills: { src: hills, depth: hillsDepth, ridge: 0.59, phoneFocus: 0.72 },
  plain: { src: plain, depth: plainDepth, ridge: 0.6, phoneFocus: 0.5 },
}

/** Cities with mountains on their skyline, by the name the forecast uses. */
export const HILLY: ReadonlySet<string> = new Set([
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

export function pictureFor(city: string | undefined): PictureName {
  return city !== undefined && HILLY.has(city) ? 'hills' : 'plain'
}
