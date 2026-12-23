import { useT } from '../lib/lang'

/** In place of the lower part of the page when its code could not be loaded. */
export default function Lost() {
  const t = useT()
  return (
    <section className="nx-wrap nx-notice" role="alert">
      <p>{t('The rest of this page could not be loaded.', '이 아래를 불러오지 못했습니다.')}</p>
      <button type="button" className="nx-button" onClick={() => window.location.reload()}>
        {t('Try again', '다시 불러오기')}
      </button>
    </section>
  )
}
