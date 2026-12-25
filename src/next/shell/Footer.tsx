import { ASSISTANT_API_BASE } from '../../lib/config/dataSources'
import { useT } from '../lib/lang'
import { href } from '../routes'
import ScreenLink from './ScreenLink'

export default function Footer({ inert }: { inert: boolean }) {
  const t = useT()
  return (
    <footer className="nx-foot" inert={inert}>
      <div className="nx-wrap">
        <div className="nx-foot-grid">
          <div>
            <h2>AirLens</h2>
            <p>
              {t(
                'We show the air where you are, and tell you where the value came from.',
                '어디에 있든 그곳의 공기를 보여 주고, 그 값이 어디서 왔는지 함께 알려 줍니다.',
              )}
            </p>
          </div>
          <div>
            <h2>{t('Explore', '둘러보기')}</h2>
            <ul>
              <li><ScreenLink screen="today" /></li>
              <li><ScreenLink screen="map" /></li>
              <li><ScreenLink screen="countries" /></li>
              <li><ScreenLink screen="stories" /></li>
            </ul>
          </div>
          <div>
            <h2>{t('About', 'AirLens에 대해')}</h2>
            <ul>
              <li><ScreenLink screen="trust" /></li>
              <li><ScreenLink screen="methods" /></li>
              {ASSISTANT_API_BASE && (
                <li><a href={href('/methodology#ask')}>{t('Ask a question', '물어보기')}</a></li>
              )}
              <li><ScreenLink screen="about" /></li>
              <li><a href={href('/legal/privacy')}>{t('Privacy', '개인정보')}</a></li>
            </ul>
          </div>
          <div>
            <h2>{t('Data', '자료')}</h2>
            <p>
              {t(
                'NOAA GEFS-Aerosols and GFS, Copernicus CAMS via Open-Meteo, AirKorea via OpenAQ, WashU SatPM, NASA FIRMS and Blue Marble.',
                'NOAA GEFS-Aerosols·GFS, 코페르니쿠스 CAMS(Open-Meteo 경유), 한국환경공단 에어코리아(OpenAQ 경유), WashU SatPM, NASA FIRMS·Blue Marble.',
              )}
            </p>
            <p>
              {t(
                'Footage of Seoul and Tokyo by FREE VIDEO HAPPY and yuki kiki, from Pexels.',
                '서울과 도쿄 영상은 Pexels의 FREE VIDEO HAPPY와 yuki kiki.',
              )}
            </p>
            {/* The forecast's licence asks for this very sentence (ATTRIBUTION.md). */}
            <p lang="en">
              Generated using Copernicus Atmosphere Monitoring Service information{' '}
              {new Date().getFullYear()}.
            </p>
          </div>
        </div>
        <div className="nx-foot-small">
          <span>© {new Date().getFullYear()} AirLens</span>
          <span>
            {t(
              'Run by Plurio (플루리오), business registration no. 242-47-01234, Republic of Korea',
              '운영 플루리오(Plurio) · 사업자등록번호 242-47-01234',
            )}
          </span>
          <a href="mailto:joy@airlens.cloud">joy@airlens.cloud</a>
          <span>{t('General guidance, not medical advice.', '일반 안내이며 의학적 조언이 아닙니다.')}</span>
        </div>
      </div>
    </footer>
  )
}
