import { useT } from '../lib/lang'
import { PICTURES, type PictureName } from './pictures'

/** Where the landscape of a screen is from (DESIGN.md §9-1). */
export default function Credit({ picture }: { picture: PictureName }) {
  const t = useT()
  const { footage } = PICTURES[picture]
  if (!footage) {
    return t('AI-made scene, not a real place.', 'AI로 만든 장면이며 실제 장소가 아닙니다.')
  }
  return (
    <>
      {t(...footage.shows)}. <a href={footage.page}>{t('Video from Pexels', 'Pexels 영상')}</a>.
    </>
  )
}
