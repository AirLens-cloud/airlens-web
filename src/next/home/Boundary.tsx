import { Component, type ReactNode } from 'react'
import { useT } from '../lib/lang'

function Lost() {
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

/**
 * Its children, or a button that loads the page again when their code did not
 * come or broke. Without it React would take the whole page away.
 */
export default class Boundary extends Component<{ children: ReactNode }, { lost: boolean }> {
  state = { lost: false }

  static getDerivedStateFromError() {
    return { lost: true }
  }

  render() {
    return this.state.lost ? <Lost /> : this.props.children
  }
}
