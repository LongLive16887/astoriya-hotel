import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router-dom'
import { PageDataContext, type PageData } from './content/pageData'
import { siteRoutes } from './routes'
import { HeadContext, type HeadCollector, type PageHead } from './site/head'

export interface RenderedPage {
  /** Markup of the page, for inside the root element. */
  html: string
  /** Null when the address rendered no page of the site. */
  head: PageHead | null
  status: number
}

const handler = createStaticHandler(siteRoutes)

/** Renders a page of the public site (an address with a language) to HTML, as the browser will then take it over. */
export async function renderPage(url: string, data: PageData): Promise<RenderedPage> {
  const context = await handler.query(new Request(url))
  if (context instanceof Response) throw new Error(`Unexpected response for ${url}`)
  const router = createStaticRouter(handler.dataRoutes, context)
  let head: PageHead | null = null
  let status = 200
  const collector: HeadCollector = {
    setHead: (value) => {
      head = value
    },
    setNotFound: () => {
      status = 404
    },
  }
  const html = renderToString(
    <StrictMode>
      <PageDataContext.Provider value={data}>
        <HeadContext.Provider value={collector}>
          <StaticRouterProvider router={router} context={context} hydrate={false} />
        </HeadContext.Provider>
      </PageDataContext.Provider>
    </StrictMode>,
  )
  return { html, head, status }
}
