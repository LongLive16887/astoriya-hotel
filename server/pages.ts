import type { Context } from 'hono'
import { getCookie } from 'hono/cookie'
import { DEFAULT_CONTENT } from '../src/content/defaults'
import { isLang } from '../src/content/localized'
import { normalizeContent } from '../src/content/normalize'
import type { PageData } from '../src/content/pageData'
import { PAGE_DATA_ID } from '../src/content/pageData'
import { POSTS_PAGE_SIZE } from '../src/content/usePosts'
import type { Lang, SiteContent } from '../src/content/types'
import type { RenderedPage } from '../src/entry-server'
import { LANG_COOKIE, parseAcceptLanguage, pickLanguage } from '../src/i18n'
import { localPath, splitLangPath } from '../src/lib/paths'
import type { Config } from './config'
import { getContentChanges, getPublicContent } from './content'
import type { Db } from './db'
import { getPublishedPost, isPostId, listPublishedPostChanges, listPublishedPosts } from './posts'
import { headTags, robotsTxt, scriptJson, sitemapXml, type PageSubject, type SitemapEntry } from './seo'

// The pages of the public site: rendered on the server into the built index.html, so that search
// engines, link previews and visitors get the text at once, and then taken over by the browser.

/** Renders the React app for an address; src/entry-server.tsx in production. */
export type PageRenderer = (url: string, data: PageData) => Promise<RenderedPage>

export interface PagesOptions {
  db: Db
  config: Config
  /** The built index.html. */
  template: string
  render: PageRenderer
}

const HEAD = /<!--head-->[\s\S]*<!--\/head-->/
const APP = /<!--app-->[\s\S]*<!--\/app-->/
const DATA = /<!--data-->[\s\S]*<!--\/data-->/
const HTML_LANG = /<html lang="[a-z-]*"/

/** Addresses that name a file (".php", ".png"): never pages, mostly scanners. */
const FILE_LIKE = /\.[a-z0-9]{1,8}$/i

/** A sitemap may list 50 000 addresses; each post takes one per language. */
const SITEMAP_POSTS = 5000

const htmlHeaders = (extra: Record<string, string> = {}) => ({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...extra })

export function createPages({ db, config, template, render }: PagesOptions) {
  for (const [name, mark] of Object.entries({ head: HEAD, app: APP, data: DATA, 'html lang': HTML_LANG })) {
    if (!mark.test(template)) throw new Error(`index.html has no "${name}" mark: the site must be built from this version`)
  }

  /** The address the visitor used, e.g. "https://astoriya.uz": behind the web server it comes in forwarded headers. */
  const origin = (c: Context): string => {
    const url = new URL(c.req.url)
    const proto = (config.trustProxy && c.req.header('x-forwarded-proto')) || url.protocol.replace(':', '')
    return `${proto === 'https' ? 'https' : 'http'}://${c.req.header('host') ?? url.host}`
  }

  const redirect = (status: 301 | 302, location: string, headers: Record<string, string> = {}) =>
    new Response(null, { status, headers: { Location: location, ...headers } })

  /** What an address shows and the data its page needs. */
  function load(page: string): { content: SiteContent; data: PageData; subject: PageSubject } {
    const { docs } = getPublicContent(db)
    const content = normalizeContent(docs, DEFAULT_CONTENT)
    const data: PageData = { content: docs }
    const room = /^\/rooms\/([^/]+)$/.exec(page)
    const post = /^\/news\/([^/]+)$/.exec(page)

    if (room) {
      const found = content.rooms.find((r) => r.visible && r.id === room[1])
      return { content, data, subject: found ? { kind: 'room', room: found } : { kind: 'other' } }
    }
    if (page !== '/' && page !== '/news' && !post) return { content, data, subject: { kind: 'other' } }

    // The pages with news: the home page, the list and a post (it shows other posts below).
    const posts = listPublishedPosts(db, POSTS_PAGE_SIZE)
    data.posts = posts
    if (!post) return { content, data, subject: { kind: page === '/' ? 'home' : 'news' } }

    const id = post[1]
    const published = isPostId(id) ? getPublishedPost(db, id) : null
    // An older post is not among the newest ones and comes separately; so does the fact that there is none.
    if (!posts.some((p) => p.id === id)) data.post = { id, data: published?.post ?? null }
    return { content, data, subject: published ? { kind: 'post', ...published } : { kind: 'other' } }
  }

  /** The app's own page without server rendering: the admin panel, and the fallback when rendering fails. */
  const shell = (head?: string) => (head ? template.replace(HEAD, head) : template)

  return {
    /** The admin panel is built in the browser and kept out of search results. */
    admin: () =>
      new Response(shell('<title>Astoria — панель управления</title>\n    <meta name="robots" content="noindex, nofollow">'), {
        headers: htmlHeaders({ 'X-Robots-Tag': 'noindex, nofollow' }),
      }),

    async page(c: Context): Promise<Response> {
      const url = new URL(c.req.url)
      const path = url.pathname
      if (FILE_LIKE.test(path)) return c.text('Not found', 404)
      // One address per page: "/ru/" is "/ru".
      if (path.length > 1 && path.endsWith('/')) return redirect(301, path.replace(/\/+$/, '') + url.search)

      const { lang, page } = splitLangPath(path)
      if (!lang) {
        // An address without a language leads to the visitor's one; "?lang=" is how old links chose it.
        const query = new URLSearchParams(url.search)
        const asked = query.get('lang')
        query.delete('lang')
        const target: Lang = isLang(asked) ? asked : pickLanguage(getCookie(c, LANG_COOKIE), parseAcceptLanguage(c.req.header('accept-language')))
        return redirect(302, localPath(target, path) + (query.size ? `?${query}` : ''), { Vary: 'Accept-Language, Cookie', 'Cache-Control': 'no-store' })
      }

      const site = origin(c)
      const { content, data, subject } = load(safeDecode(page))
      let rendered: RenderedPage
      try {
        rendered = await render(site + path, data)
      } catch (error) {
        // The browser can still build the page itself.
        console.error(`Could not render ${path}:`, error)
        return new Response(shell(), { headers: htmlHeaders() })
      }
      if (!rendered.head) return new Response(shell(), { headers: htmlHeaders() })

      const found = rendered.status === 200 && subject.kind !== 'other'
      const html = template
        .replace(HTML_LANG, `<html lang="${lang}"`)
        .replace(HEAD, () => headTags({ head: rendered.head!, lang, page, origin: site, found, content, subject }))
        .replace(APP, () => rendered.html)
        .replace(DATA, () => `<script id="${PAGE_DATA_ID}" type="application/json">${scriptJson(data)}</script>`)
      return new Response(html, { status: found ? 200 : 404, headers: htmlHeaders({ 'Content-Language': lang }) })
    },

    sitemap(c: Context): Response {
      const { docs } = getPublicContent(db)
      const content = normalizeContent(docs, DEFAULT_CONTENT)
      const changed = getContentChanges(db)
      const posts = listPublishedPostChanges(db, SITEMAP_POSTS)
      const newestPost = Math.max(0, ...posts.map((post) => post.updatedAt))
      const siteChanged = Math.max(newestPost, ...Object.values(changed))
      const entries: SitemapEntry[] = [
        { page: '/', updatedAt: siteChanged },
        ...content.rooms.filter((room) => room.visible).map((room) => ({ page: `/rooms/${room.id}`, updatedAt: changed.rooms ?? siteChanged })),
        ...(posts.length ? [{ page: '/news', updatedAt: newestPost }] : []),
        ...posts.map((post) => ({ page: `/news/${post.id}`, updatedAt: post.updatedAt })),
      ]
      return new Response(sitemapXml(origin(c), entries), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-cache' } })
    },

    robots: (c: Context) => c.text(robotsTxt(origin(c)), 200, { 'Cache-Control': 'no-cache' }),
  }
}

function safeDecode(path: string): string {
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

