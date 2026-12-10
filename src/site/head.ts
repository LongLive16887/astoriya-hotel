import { createContext } from 'react'
import { LANGS, type Lang } from '../content/types'
import { localPath } from '../lib/paths'

/** What a page says about itself for the document head. */
export interface PageHead {
  title: string
  description: string
  /** Picture for link previews; the site's general one when missing. */
  image?: string
  /** "article" for a news post. */
  type?: 'website' | 'article'
}

/**
 * Told about the page while the server renders it: its head and whether it exists.
 * Absent in the browser, where the head is updated in place.
 */
export interface HeadCollector {
  setHead(head: PageHead): void
  /** The address shows a "not found" screen: the server answers 404. */
  setNotFound(): void
}

export const HeadContext = createContext<HeadCollector | null>(null)

/** Addresses of one page in every language, plus the address without a language ("x-default"). */
export function alternates(origin: string, page: string): { hreflang: Lang | 'x-default'; href: string }[] {
  return [
    ...LANGS.map((lang) => ({ hreflang: lang, href: origin + localPath(lang, page) })),
    { hreflang: 'x-default' as const, href: origin + page },
  ]
}

/** In the browser, after moving to another page without a reload: brings the head up to date. */
export function syncHead(head: PageHead, lang: Lang, page: string) {
  const origin = window.location.origin
  const set = (selector: string, attribute: string, value: string) => document.head.querySelector(selector)?.setAttribute(attribute, value)
  document.title = head.title
  set('meta[name="description"]', 'content', head.description)
  set('meta[property="og:title"]', 'content', head.title)
  set('meta[property="og:description"]', 'content', head.description)
  set('meta[property="og:url"]', 'content', origin + localPath(lang, page))
  set('link[rel="canonical"]', 'href', origin + localPath(lang, page))
  for (const { hreflang, href } of alternates(origin, page)) set(`link[rel="alternate"][hreflang="${hreflang}"]`, 'href', href)
}
