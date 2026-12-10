import { createInstance, type i18n as I18n } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { LANGS, type Lang } from '../content/types'
import { glueDashes, isLang } from '../content/localized'
import en from './en'
import ru from './ru'
import uz from './uz'

const resources = {
  uz: { translation: uz },
  ru: { translation: ru },
  en: { translation: en },
}

const instances: Partial<Record<Lang, I18n>> = {}

/**
 * The dictionary of one language. Every page has its language in the address (/ru/…), and the
 * server renders pages in several languages at once, so each language has an instance of its own.
 */
export function i18nFor(lang: Lang): I18n {
  let instance = instances[lang]
  if (!instance) {
    instance = createInstance()
    void instance
      .use(initReactI18next)
      .use({ type: 'postProcessor', name: 'glueDashes', process: (value: string) => glueDashes(value) })
      .init({
        resources,
        lng: lang,
        fallbackLng: 'en',
        supportedLngs: LANGS,
        interpolation: { escapeValue: false },
        postProcess: ['glueDashes'],
        // The dictionaries are bundled, so the instance is ready as soon as it is created.
        initAsync: false,
      })
    instances[lang] = instance
  }
  return instance
}

/** Cookie with the language the visitor chose; the server reads it for addresses without a language. */
export const LANG_COOKIE = 'lang'
const LEGACY_STORAGE_KEY = 'astoria:lang'

// Visitors from neighbouring countries usually read Russian better than English.
const RUSSIAN_READERS = ['kk', 'ky', 'tg', 'tk', 'be']

/**
 * The language for a visitor who opened an address without one: their saved choice, then the
 * first language their browser asks for that the site has, then English. Crawlers and link
 * previews name no language (`accepted` is null) and get Russian, the hotel's main one.
 */
export function pickLanguage(saved: string | null | undefined, accepted: readonly string[] | null): Lang {
  if (isLang(saved)) return saved
  if (accepted === null) return 'ru'
  for (const tag of accepted) {
    const base = tag.trim().toLowerCase().split('-')[0]
    if (isLang(base)) return base
    if (RUSSIAN_READERS.includes(base)) return 'ru'
  }
  return 'en'
}

/** Languages of an Accept-Language header, most wanted first. */
export function parseAcceptLanguage(header: string | null | undefined): string[] | null {
  if (!header?.trim()) return null
  return header
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';')
      const q = params.map((p) => /^\s*q=([\d.]+)\s*$/.exec(p)?.[1]).find(Boolean)
      return { tag: tag.trim(), q: q === undefined ? 1 : Number(q) }
    })
    .filter((item) => item.tag && item.tag !== '*' && item.q > 0)
    .sort((a, b) => b.q - a.q)
    .map((item) => item.tag)
}

function savedLanguage(): string | null {
  const cookie = new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=([a-z]{2})`).exec(document.cookie)?.[1]
  if (cookie) return cookie
  try {
    // Chosen before the language moved into the address.
    return localStorage.getItem(LEGACY_STORAGE_KEY)
  } catch {
    return null
  }
}

/** In the browser: the language for an address without one (`?lang=` wins, for old links). */
export function preferredLanguage(): Lang {
  const fromUrl = new URLSearchParams(window.location.search).get('lang')
  if (isLang(fromUrl)) return fromUrl
  return pickLanguage(savedLanguage(), navigator.languages ?? [navigator.language])
}

/** Remembers the language the visitor switched to, for a year. */
export function rememberLanguage(lang: Lang) {
  document.cookie = `${LANG_COOKIE}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax`
}
