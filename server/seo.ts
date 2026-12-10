import { paragraphs, tr } from '../src/content/localized'
import { LANGS, type Lang, type Post, type Room, type SiteContent } from '../src/content/types'
import { instagramHref, normalizePhone, safeHref, telegramHref } from '../src/lib/links'
import { localPath } from '../src/lib/paths'
import { isVerificationCode } from '../src/lib/verification'
import { alternates, type PageHead } from '../src/site/head'
import { i18nFor } from '../src/i18n'

// Everything search engines and link previews read besides the page itself: the tags of the
// document head, structured data, sitemap.xml and robots.txt.

/** What the address shows; decides the structured data of the page. */
export type PageSubject =
  | { kind: 'home' }
  | { kind: 'room'; room: Room }
  | { kind: 'news' }
  | { kind: 'post'; post: Post; updatedAt: number }
  | { kind: 'other' }

const DEFAULT_IMAGE = '/og-image.jpg'
const OG_LOCALE: Record<Lang, string> = { uz: 'uz_UZ', ru: 'ru_RU', en: 'en_US' }
const CITY: Record<Lang, string> = { uz: 'Samarqand', ru: 'Самарканд', en: 'Samarkand' }

export const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** JSON that is safe inside a <script> element. */
export const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c')

const absolute = (origin: string, url: string) => (url.startsWith('/') ? origin + url : url)
const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Drops empty values, so that the data says nothing instead of something blank. */
function compact<T extends Record<string, unknown>>(object: T): T {
  return Object.fromEntries(
    Object.entries(object).filter(([, value]) => value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0)),
  ) as T
}

function hotel(content: SiteContent, lang: Lang, origin: string) {
  const { settings } = content
  const city = CITY[lang]
  const address = tr(settings.address, lang)
  // The address usually ends with the city, which has a field of its own.
  const street = address.replace(new RegExp(`[,\\s]*${city}\\s*$`, 'i'), '') || address
  const prices = content.rooms.filter((room) => room.visible && room.priceUsd > 0).map((room) => room.priceUsd)
  return compact({
    '@type': 'Hotel',
    '@id': `${origin}/#hotel`,
    name: settings.hotelName,
    description: tr(settings.hero.subtitle, lang),
    url: origin + localPath(lang),
    image: [...new Set([settings.hero.image, settings.about.image, settings.spa.image].filter(Boolean))].map((src) => absolute(origin, src)),
    telephone: normalizePhone(settings.phone),
    email: settings.email,
    address: compact({ '@type': 'PostalAddress', streetAddress: street, addressLocality: city, addressCountry: 'UZ' }),
    geo: { '@type': 'GeoCoordinates', latitude: settings.location.lat, longitude: settings.location.lng },
    hasMap: settings.mapUrl && safeHref(settings.mapUrl) !== '#' ? settings.mapUrl : undefined,
    checkinTime: settings.checkIn,
    checkoutTime: settings.checkOut,
    priceRange: prices.length ? `$${Math.min(...prices)}–$${Math.max(...prices)}` : undefined,
    amenityFeature: content.services
      .filter((service) => service.visible && tr(service.title, lang))
      .map((service) => ({ '@type': 'LocationFeatureSpecification', name: tr(service.title, lang), value: true })),
    sameAs: [settings.telegram && telegramHref(settings.telegram), settings.instagram && instagramHref(settings.instagram)].filter(Boolean),
  })
}

function breadcrumbs(items: { name: string; url: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: item.url })),
  }
}

/** Structured data (schema.org) of a page: the hotel everywhere, plus what the page itself is about. */
export function structuredData(subject: PageSubject, content: SiteContent, lang: Lang, origin: string): object {
  const { settings } = content
  const t = i18nFor(lang).t
  const home = { name: settings.hotelName, url: origin + localPath(lang) }
  const graph: object[] = [hotel(content, lang, origin)]

  if (subject.kind === 'home') {
    // The name search engines show for the site.
    graph.push({ '@type': 'WebSite', '@id': `${origin}/#website`, name: settings.hotelName, url: `${origin}/`, inLanguage: lang })
  } else if (subject.kind === 'room') {
    const { room } = subject
    const url = origin + localPath(lang, `/rooms/${room.id}`)
    graph.push(
      compact({
        '@type': 'HotelRoom',
        '@id': `${url}#room`,
        name: tr(room.name, lang),
        description: tr(room.summary, lang) || paragraphs(tr(room.description, lang))[0],
        url,
        image: room.images.map((src) => absolute(origin, src)),
        occupancy: { '@type': 'QuantitativeValue', maxValue: room.guests },
        bed: tr(room.beds, lang),
        floorSize: room.area > 0 ? { '@type': 'QuantitativeValue', value: room.area, unitCode: 'MTK' } : undefined,
        amenityFeature: room.amenities.map((amenity) => ({ '@type': 'LocationFeatureSpecification', name: t(`amenities.${amenity}`), value: true })),
        containedInPlace: { '@id': `${origin}/#hotel` },
      }),
      breadcrumbs([home, { name: t('nav.rooms'), url: `${home.url}#rooms` }, { name: tr(room.name, lang), url }]),
    )
  } else if (subject.kind === 'news') {
    graph.push(breadcrumbs([home, { name: t('news.pageTitle'), url: origin + localPath(lang, '/news') }]))
  } else if (subject.kind === 'post') {
    const { post, updatedAt } = subject
    const url = origin + localPath(lang, `/news/${post.id}`)
    const publisher = { '@type': 'Organization', name: settings.hotelName, url: `${origin}/`, logo: { '@type': 'ImageObject', url: `${origin}/icon-512.png` } }
    graph.push(
      compact({
        '@type': 'NewsArticle',
        headline: tr(post.title, lang).slice(0, 110),
        description: tr(post.excerpt, lang),
        image: post.image ? [absolute(origin, post.image)] : undefined,
        datePublished: post.date || undefined,
        dateModified: new Date(updatedAt).toISOString(),
        inLanguage: lang,
        mainEntityOfPage: url,
        author: publisher,
        publisher,
      }),
      breadcrumbs([home, { name: t('news.pageTitle'), url: origin + localPath(lang, '/news') }, { name: tr(post.title, lang), url }]),
    )
  }
  return { '@context': 'https://schema.org', '@graph': graph }
}

export interface HeadInput {
  head: PageHead
  lang: Lang
  /** The page without its language, e.g. "/rooms/family-room". */
  page: string
  origin: string
  /** Missing pages are kept out of search results and have no address to prefer. */
  found: boolean
  content: SiteContent
  subject: PageSubject
}

/** The tags of the document head that differ from page to page. */
export function headTags({ head, lang, page, origin, found, content, subject }: HeadInput): string {
  const { settings } = content
  const url = origin + localPath(lang, page)
  const image = head.image || DEFAULT_IMAGE
  const tag = (name: string, attributes: Record<string, string>) =>
    `<${name} ${Object.entries(attributes)
      .map(([key, value]) => `${key}="${escapeHtml(value)}"`)
      .join(' ')}>`
  const tags = [`<title>${escapeHtml(head.title)}</title>`, tag('meta', { name: 'description', content: head.description })]

  if (found) {
    tags.push(tag('link', { rel: 'canonical', href: url }))
    for (const { hreflang, href } of alternates(origin, page)) tags.push(tag('link', { rel: 'alternate', hreflang, href }))
  } else {
    tags.push(tag('meta', { name: 'robots', content: 'noindex' }))
  }

  tags.push(
    tag('meta', { property: 'og:type', content: head.type ?? 'website' }),
    tag('meta', { property: 'og:site_name', content: settings.hotelName }),
    tag('meta', { property: 'og:title', content: head.title }),
    tag('meta', { property: 'og:description', content: head.description }),
    tag('meta', { property: 'og:url', content: url }),
    tag('meta', { property: 'og:image', content: absolute(origin, image) }),
  )
  if (image === DEFAULT_IMAGE) {
    tags.push(tag('meta', { property: 'og:image:width', content: '1200' }), tag('meta', { property: 'og:image:height', content: '630' }))
  }
  tags.push(tag('meta', { property: 'og:locale', content: OG_LOCALE[lang] }))
  for (const other of LANGS) if (other !== lang) tags.push(tag('meta', { property: 'og:locale:alternate', content: OG_LOCALE[other] }))
  tags.push(tag('meta', { name: 'twitter:card', content: 'summary_large_image' }))

  if (isVerificationCode(settings.googleVerification)) tags.push(tag('meta', { name: 'google-site-verification', content: settings.googleVerification }))
  if (isVerificationCode(settings.yandexVerification)) tags.push(tag('meta', { name: 'yandex-verification', content: settings.yandexVerification }))

  // The photo of the first screen is the largest thing on the home page: start loading it at once.
  if (subject.kind === 'home' && settings.hero.image) {
    tags.push(tag('link', { rel: 'preload', as: 'image', href: settings.hero.image, fetchpriority: 'high' }))
  }
  if (found) tags.push(`<script type="application/ld+json">${scriptJson(structuredData(subject, content, lang, origin))}</script>`)
  // Without scripts nothing would reveal the parts of the page that fade in on scroll or on load.
  tags.push('<noscript><style>.reveal{opacity:1!important;transform:none!important}.img{opacity:1!important}</style></noscript>')
  return tags.join('\n    ')
}

export interface SitemapEntry {
  /** The page without a language, e.g. "/rooms/family-room". */
  page: string
  /** When it last changed, in milliseconds. */
  updatedAt: number
}

/** sitemap.xml: every page in every language, each with links to its other languages. */
export function sitemapXml(origin: string, entries: SitemapEntry[]): string {
  const urls = entries.flatMap(({ page, updatedAt }) => {
    const links = alternates(origin, page)
      .map(({ hreflang, href }) => `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${escapeHtml(href)}"/>`)
      .join('\n')
    return LANGS.map(
      (lang) => `  <url>\n    <loc>${escapeHtml(origin + localPath(lang, page))}</loc>\n    <lastmod>${isoDate(updatedAt)}</lastmod>\n${links}\n  </url>`,
    )
  })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`
}

export const robotsTxt = (origin: string) => `User-agent: *\nDisallow: /admin\n\nSitemap: ${origin}/sitemap.xml\n`
