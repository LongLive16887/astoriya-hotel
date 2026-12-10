import { createContext, useContext } from 'react'
import type { ContentKey } from './types'

/**
 * What the server puts into a page next to its HTML, so that the browser starts from the same
 * content without asking for it again. Raw documents, as the API returns them.
 */
export interface PageData {
  content: Partial<Record<ContentKey, unknown>>
  /** The newest published posts, on the pages that show news. */
  posts?: unknown[]
  /** The post of a news page when it is not among `posts`; `data` is null for a missing post. */
  post?: { id: string; data: unknown }
}

export const PAGE_DATA_ID = 'page-data'

export const PageDataContext = createContext<PageData | null>(null)

/** Null when the page was not rendered by the server (development, or the server was restarting). */
export const usePageData = () => useContext(PageDataContext)

/** In the browser: the data the server left in the page. */
export function readPageData(): PageData | null {
  const text = document.getElementById(PAGE_DATA_ID)?.textContent
  if (!text) return null
  try {
    return JSON.parse(text) as PageData
  } catch {
    return null
  }
}
