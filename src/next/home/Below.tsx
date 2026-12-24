import type { ComponentProps } from 'react'
import { useT } from '../lib/lang'
import { href } from '../routes'
import Service from '../shell/Service'
import Sources from './Sources'
import Stories from './Stories'
import './below.css'

/** What comes after the day ahead: the sources, the API and the stories. */
export default function Below(props: ComponentProps<typeof Sources>) {
  const t = useT()
  return (
    <>
      <Sources {...props} />
      <Service
        title={t(
          'Use the same values in your organization’s service',
          '같은 값을 기관의 서비스에서도 쓸 수 있습니다',
        )}
        lead={t(
          'The public grid API needs no key. Every response names its source and says what the value cannot tell you.',
          '공개 격자 API는 열쇠 없이 부를 수 있습니다. 응답마다 자료의 출처와 이 값이 알려 주지 못하는 것이 함께 옵니다.',
        )}
      >
        <a className="nx-button" href={href('/trust#api')}>
          {t('Read the API guide', 'API 안내 보기')}
        </a>
      </Service>
      <Stories />
    </>
  )
}
