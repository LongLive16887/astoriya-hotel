import { Link, type LinkProps } from 'react-router-dom'
import { useLang } from '../i18n/useLang'
import { localPath } from '../lib/paths'

interface SiteLinkProps extends Omit<LinkProps, 'to'> {
  /** A page of the site without the language: "/news", or a section of a page as { pathname, hash }. */
  to: string | { pathname: string; hash?: string }
}

/** A link to a page of the site in the language being shown: to="/news" leads to "/ru/news". */
export function SiteLink({ to, ...props }: SiteLinkProps) {
  const lang = useLang()
  const target = typeof to === 'string' ? localPath(lang, to) : { ...to, pathname: localPath(lang, to.pathname) }
  return <Link to={target} {...props} />
}
