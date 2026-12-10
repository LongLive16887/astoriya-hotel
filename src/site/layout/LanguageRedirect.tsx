import { Navigate, useLocation } from 'react-router-dom'
import { preferredLanguage } from '../../i18n'
import { localPath } from '../../lib/paths'

/**
 * Sends an address without a language to the visitor's language: "/rooms/x" → "/ru/rooms/x".
 * The server does this itself; this covers the cases when the page was not rendered by it
 * (development, or the static copy shown while the server restarts).
 */
export function LanguageRedirect() {
  const { pathname, search, hash } = useLocation()
  const params = new URLSearchParams(search)
  const lang = preferredLanguage()
  params.delete('lang')
  const query = params.size ? `?${params}` : ''
  return <Navigate to={`${localPath(lang, pathname.replace(/\/+$/, '') || '/')}${query}${hash}`} replace />
}
