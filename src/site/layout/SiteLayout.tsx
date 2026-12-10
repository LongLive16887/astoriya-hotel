import { useEffect } from 'react'
import { Outlet, useLocation, useParams } from 'react-router-dom'
import { I18nextProvider, useTranslation } from 'react-i18next'
import { RevealObserver } from '../../components/RevealObserver'
import { Splash } from '../../components/Splash'
import { ContentProvider } from '../../content/ContentProvider'
import { useContentStatus } from '../../content/context'
import { isLang } from '../../content/localized'
import type { Lang } from '../../content/types'
import { i18nFor } from '../../i18n'
import { splitLangPath } from '../../lib/paths'
import { BookingProvider } from '../booking/BookingProvider'
import { Footer } from './Footer'
import { Header } from './Header'
import { LanguageRedirect } from './LanguageRedirect'
import { MobileActionBar } from './MobileActionBar'
import { ScrollManager } from './ScrollManager'

/** The public site in the language named by the address: /ru/…, /en/…, /uz/…. */
export function SiteLayout() {
  const { lang } = useParams()
  // An address such as /rooms/x has no language in front.
  if (!isLang(lang)) return <LanguageRedirect />
  return (
    <I18nextProvider i18n={i18nFor(lang)}>
      <ContentProvider>
        <Site lang={lang} />
      </ContentProvider>
    </I18nextProvider>
  )
}

function Site({ lang }: { lang: Lang }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const status = useContentStatus()

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  if (status === 'loading') return <Splash />

  return (
    <BookingProvider>
      <a href="#main" className="skip-link">
        {t('a11y.skip')}
      </a>
      <Header overlay={splitLangPath(pathname).page === '/'} />
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
      <MobileActionBar />
      <ScrollManager />
      <RevealObserver />
    </BookingProvider>
  )
}
