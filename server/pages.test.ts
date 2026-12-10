import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_CONTENT, DEFAULT_POSTS } from '../src/content/defaults'
import type { PageData } from '../src/content/pageData'
import type { Room, SiteSettings } from '../src/content/types'
import { renderPage } from '../src/entry-server'
import { createApp } from './app'
import { getContent, saveContent, seedContent } from './content'
import { openDb } from './db'
import type { PageRenderer } from './pages'
import { savePost } from './posts'

const NOW = Date.UTC(2026, 11, 10, 9, 0)
const HOST = 'astoria.test'
const ORIGIN = `https://${HOST}`
// The page template as Vite gets it; the marks the server needs are the same after the build.
const template = readFileSync(path.join(import.meta.dirname, '..', 'index.html'), 'utf8')

function setup({ render = renderPage as PageRenderer, settings = {} as Partial<SiteSettings> } = {}) {
  const db = openDb(':memory:')
  seedContent(db, NOW)
  const save = <K extends 'settings' | 'rooms'>(key: K, data: unknown) => saveContent(db, key, data, getContent(db, key)!.version, 'test', NOW)
  if (Object.keys(settings).length) save('settings', { ...DEFAULT_CONTENT.settings, ...settings })
  const app = createApp({
    db,
    pages: { template, render },
    config: { port: 0, host: '127.0.0.1', dataDir: mkdtempSync(path.join(tmpdir(), 'astoria-')), trustProxy: true, staticDir: null, template: null, version: 'test' },
    now: () => NOW,
  })
  // As the web server passes requests on: the visitor's host and scheme in headers.
  const get = (url: string, headers: Record<string, string> = {}) =>
    app.request(`http://127.0.0.1${url}`, { headers: { host: HOST, 'x-forwarded-proto': 'https', ...headers } })
  return { db, get, save }
}

const attribute = (html: string, pattern: RegExp) => pattern.exec(html)?.[1]
/** The site glues dashes to the word before them with a no-break space; the tests spell plain spaces. */
const spaced = (text: string | undefined) => text?.replaceAll('\u00a0', ' ')
const pageData = (html: string) => JSON.parse(attribute(html, /<script id="page-data" type="application\/json">(.*?)<\/script>/s) ?? 'null') as PageData | null
const structured = (html: string) =>
  (JSON.parse(attribute(html, /<script type="application\/ld\+json">(.*?)<\/script>/s) ?? '{}')['@graph'] ?? []) as { '@type': string; [key: string]: unknown }[]

describe('addresses without a language', () => {
  it('lead to the language of the visitor', async () => {
    const { get } = setup()
    const to = async (url: string, headers?: Record<string, string>) => {
      const res = await get(url, headers)
      expect(res.status).toBe(302)
      return res.headers.get('location')
    }
    // Crawlers and link previews name no language.
    expect(await to('/')).toBe('/ru')
    expect(await to('/', { 'accept-language': 'en-US,en;q=0.9,ru;q=0.8' })).toBe('/en')
    expect(await to('/', { 'accept-language': 'ru;q=0.5, uz;q=0.9' })).toBe('/uz')
    expect(await to('/', { 'accept-language': 'kk-KZ' })).toBe('/ru')
    expect(await to('/', { 'accept-language': 'de-DE,de;q=0.9' })).toBe('/en')
    // The choice made with the language switch wins.
    expect(await to('/rooms/family-room', { 'accept-language': 'en', cookie: 'lang=uz' })).toBe('/uz/rooms/family-room')
    // Links made before the language moved into the address.
    expect(await to('/news?lang=en&from=telegram', { cookie: 'lang=uz' })).toBe('/en/news?from=telegram')
  })

  it('are not cached and say what the answer depends on', async () => {
    const res = await setup().get('/')
    expect(res.headers.get('vary')).toBe('Accept-Language, Cookie')
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('have one spelling: no slash at the end', async () => {
    const res = await setup().get('/ru/?utm=1')
    expect(res.status).toBe(301)
    expect(res.headers.get('location')).toBe('/ru?utm=1')
  })
})

describe('rendered pages', () => {
  it('give the home page with its text, head and data', async () => {
    const res = await setup().get('/ru')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-language')).toBe('ru')
    const html = await res.text()
    expect(html).toContain('<html lang="ru"')
    expect(html).not.toContain('class="boot"')
    expect(spaced(attribute(html, /<title>(.*?)<\/title>/))).toBe('Astoria Boutique &amp; SPA — бутик-отель в Самарканде')
    expect(attribute(html, /<link rel="canonical" href="(.*?)">/)).toBe(`${ORIGIN}/ru`)
    for (const [lang, href] of [['uz', '/uz'], ['ru', '/ru'], ['en', '/en'], ['x-default', '/']]) {
      expect(html).toContain(`<link rel="alternate" hreflang="${lang}" href="${ORIGIN}${href}">`)
    }
    expect(html).toContain(`<meta property="og:image" content="${ORIGIN}/og-image.jpg">`)
    // The text and the links are in the HTML itself.
    expect(html).toContain('Гармония уюта и элегантности')
    expect(html).toContain('href="/ru/rooms/double-deluxe"')
    expect(html).toContain('Двухместный делюкс')
    expect(html).toContain(`href="/ru/news/${DEFAULT_POSTS[0].id}"`)
    // The browser starts from the same content.
    const data = pageData(html)!
    expect((data.content.settings as SiteSettings).phone).toBe(DEFAULT_CONTENT.settings.phone)
    expect(data.posts).toHaveLength(DEFAULT_POSTS.length)
    const types = structured(html).map((item) => item['@type'])
    expect(types).toEqual(['Hotel', 'WebSite'])
    expect(structured(html)[0]).toMatchObject({
      name: 'Astoria Boutique & SPA',
      telephone: '+998557050010',
      address: { streetAddress: 'ул. Абдурахмана Джами, 98', addressLocality: 'Самарканд', addressCountry: 'UZ' },
      url: `${ORIGIN}/ru`,
    })
  })

  it('give every language its own text', async () => {
    const { get } = setup()
    const en = await (await get('/en')).text()
    expect(en).toContain('<html lang="en"')
    expect(en).toContain('Where comfort meets elegance')
    expect(en).toContain('href="/en/rooms/double-deluxe"')
    const uz = await (await get('/uz')).text()
    expect(uz).toContain('Qulaylik va nafislik uygʻunligi')
    expect(attribute(uz, /<meta property="og:locale" content="(.*?)">/)).toBe('uz_UZ')
  })

  it('describe a room page', async () => {
    const res = await setup().get('/en/rooms/family-room')
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(spaced(attribute(html, /<title>(.*?)<\/title>/))).toBe('Family Room — Astoria Boutique &amp; SPA')
    expect(attribute(html, /<link rel="canonical" href="(.*?)">/)).toBe(`${ORIGIN}/en/rooms/family-room`)
    expect(html).toContain(`hreflang="x-default" href="${ORIGIN}/rooms/family-room"`)
    const room = DEFAULT_CONTENT.rooms.find((r) => r.id === 'family-room')!
    expect(attribute(html, /<meta property="og:image" content="(.*?)">/)).toBe(ORIGIN + room.images[0])
    expect(html).toContain('<h1 class="h-section">Family Room</h1>')
    expect(pageData(html)!.posts).toBeUndefined()
    const [, hotelRoom, crumbs] = structured(html)
    expect(hotelRoom).toMatchObject({ '@type': 'HotelRoom', name: 'Family Room', occupancy: { maxValue: room.guests } })
    expect(crumbs['@type']).toBe('BreadcrumbList')
  })

  it('answer 404 for what is not there, without an address to index', async () => {
    const { get, save } = setup()
    save('rooms', { items: DEFAULT_CONTENT.rooms.map((room: Room) => (room.id === 'triple-deluxe' ? { ...room, visible: false } : room)) })
    for (const url of ['/ru/rooms/penthouse', '/ru/rooms/triple-deluxe', '/ru/nothing', '/ru/news/no-such-post']) {
      const res = await get(url)
      expect(res.status, url).toBe(404)
      const html = await res.text()
      expect(html, url).toContain('<meta name="robots" content="noindex">')
      expect(html, url).not.toContain('rel="canonical"')
      expect(html, url).toContain('<h1')
    }
    const scanner = await get('/wp-login.php')
    expect(scanner.status).toBe(404)
    expect(scanner.headers.get('content-type')).toContain('text/plain')
  })

  it('describe a news post, also one that is not among the newest', async () => {
    const { get, db } = setup()
    const old = DEFAULT_POSTS[DEFAULT_POSTS.length - 1]
    const res = await get(`/ru/news/${old.id}`)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(attribute(html, /<meta property="og:type" content="(.*?)">/)).toBe('article')
    expect(structured(html).map((item) => item['@type'])).toEqual(['Hotel', 'NewsArticle', 'BreadcrumbList'])
    expect(pageData(html)!.post).toBeUndefined()

    // Thirty newer posts push it off the first page of news; a draft stays hidden.
    for (let i = 0; i < 30; i++) savePost(db, `newer-${i}`, { ...old, date: '2026-12-01' }, 'test', NOW)
    savePost(db, 'draft', { ...old, published: false }, 'test', NOW)
    const later = await get(`/ru/news/${old.id}`)
    expect(later.status).toBe(200)
    const laterHtml = await later.text()
    expect(pageData(laterHtml)!.post?.id).toBe(old.id)
    expect(spaced(laterHtml)).toContain(`<h1 class="h-section">${old.title.ru}</h1>`)
    expect((await get('/ru/news/draft')).status).toBe(404)
  })

  it('follow the booking switch', async () => {
    const off = await (await setup().get('/ru/rooms/double-deluxe')).text()
    expect(off).not.toContain('type="date"')
    expect(off).toContain('href="tel:+998557050010"')
    const { get } = setup({ settings: { bookingForm: true } })
    expect(await (await get('/ru/rooms/double-deluxe')).text()).toContain('type="date"')
    expect(await (await get('/ru')).text()).toContain('class="booking-bar')
  })

  it('carry the verification codes of search consoles', async () => {
    const { get } = setup({ settings: { googleVerification: 'abc_DEF-123', yandexVerification: '"><script>alert(1)</script>' } })
    const html = await (await get('/ru')).text()
    expect(html).toContain('<meta name="google-site-verification" content="abc_DEF-123">')
    expect(html).not.toContain('yandex-verification')
    expect(html).not.toContain('<script>alert(1)</script>')
  })

  it('fall back to the app itself when rendering fails', async () => {
    const failing: PageRenderer = () => Promise.reject(new Error('boom'))
    const res = await setup({ render: failing }).get('/ru')
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('class="boot"')
    expect(html).not.toContain('page-data')
  })
})

describe('the admin panel', () => {
  it('is the bare app, kept out of search results', async () => {
    const { get } = setup()
    for (const url of ['/admin', '/admin/bookings']) {
      const res = await get(url)
      expect(res.status).toBe(200)
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow')
      const html = await res.text()
      expect(html).toContain('<meta name="robots" content="noindex, nofollow">')
      expect(html).toContain('class="boot"')
      expect(html).not.toContain('page-data')
    }
  })
})

describe('sitemap.xml and robots.txt', () => {
  it('list every page in every language', async () => {
    const { get, db, save } = setup()
    save('rooms', { items: DEFAULT_CONTENT.rooms.map((room: Room) => (room.id === 'triple-deluxe' ? { ...room, visible: false } : room)) })
    savePost(db, 'draft', { ...DEFAULT_POSTS[0], published: false }, 'test', NOW)
    const res = await get('/sitemap.xml')
    expect(res.headers.get('content-type')).toContain('application/xml')
    const xml = await res.text()
    const locations = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1].replace(ORIGIN, ''))
    const pages = ['', '/rooms/double-deluxe', '/rooms/family-room', '/news', ...DEFAULT_POSTS.map((post) => `/news/${post.id}`)]
    expect(locations.sort()).toEqual(pages.flatMap((page) => ['uz', 'ru', 'en'].map((lang) => `/${lang}${page}`)).sort())
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}/rooms/family-room"/>`)
    expect(xml).toContain('<lastmod>2026-12-10</lastmod>')
  })

  it('point search engines to the sitemap', async () => {
    const res = await setup().get('/robots.txt')
    expect(await res.text()).toBe(`User-agent: *\nDisallow: /admin\n\nSitemap: ${ORIGIN}/sitemap.xml\n`)
  })

  it('keep API answers out of search results', async () => {
    expect((await setup().get('/api/content')).headers.get('x-robots-tag')).toBe('noindex')
  })
})
