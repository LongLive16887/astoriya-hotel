import { useParams } from 'react-router-dom'
import { RouteError } from '../../components/RouteError'
import { isLang } from '../../content/localized'

/** The error screen of the public site, in the language of the address when it has one. */
export function SiteError() {
  const { lang } = useParams()
  return <RouteError lang={isLang(lang) ? lang : undefined} />
}
