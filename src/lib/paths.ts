import { isLang } from '../content/localized'
import type { Lang } from '../content/types'

/** Address of a site page in a language: localPath('ru', '/rooms/x') → "/ru/rooms/x", the home page → "/ru". */
export const localPath = (lang: Lang, path = '/') => (path === '/' ? `/${lang}` : `/${lang}${path}`)

/**
 * Splits an address into its language and the page: "/ru/rooms/x" → ru and "/rooms/x".
 * `lang` is null for an address without a language; `page` is then the address itself.
 */
export function splitLangPath(pathname: string): { lang: Lang | null; page: string } {
  const match = /^\/([a-z]{2})(?=\/|$)(.*)$/.exec(pathname)
  if (match && isLang(match[1])) return { lang: match[1], page: match[2].replace(/\/+$/, '') || '/' }
  return { lang: null, page: pathname }
}
