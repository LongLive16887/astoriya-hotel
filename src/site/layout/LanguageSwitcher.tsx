import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LANGS } from '../../content/types'
import { rememberLanguage } from '../../i18n'
import { useLang } from '../../i18n/useLang'
import { localPath, splitLangPath } from '../../lib/paths'
import { KEEP_SCROLL } from './nav'

const LABELS = { uz: 'Oʻzbekcha', ru: 'Русский', en: 'English' } as const

/** Links to the page being shown in the other languages. */
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  const current = useLang()
  const { pathname, search, hash } = useLocation()
  const { page } = splitLangPath(pathname)
  return (
    <div className={`lang-switch ${className}`} role="group" aria-label={t('a11y.language')}>
      {LANGS.map((lang) => (
        <Link
          key={lang}
          to={`${localPath(lang, page)}${search}${hash}`}
          // The same page in another language: stay where the visitor was reading.
          state={KEEP_SCROLL}
          hrefLang={lang}
          lang={lang}
          className="lang-switch__option"
          aria-current={lang === current ? 'true' : undefined}
          title={LABELS[lang]}
          onClick={() => rememberLanguage(lang)}
        >
          {lang.toUpperCase()}
        </Link>
      ))}
    </div>
  )
}
