import type { RouteObject } from 'react-router-dom'
import { LanguageRedirect } from './site/layout/LanguageRedirect'
import { SiteError } from './site/layout/SiteError'
import { SiteLayout } from './site/layout/SiteLayout'
import { HomePage } from './site/pages/HomePage'
import { NewsPage } from './site/pages/NewsPage'
import { NotFoundPage } from './site/pages/NotFoundPage'
import { PostPage } from './site/pages/PostPage'
import { RoomPage } from './site/pages/RoomPage'

/**
 * The public site. The same routes are rendered by the server (src/entry-server.tsx) and then
 * taken over by the browser (src/main.tsx), so everything here must render without a browser.
 */
export const siteRoutes: RouteObject[] = [
  {
    path: '/:lang',
    element: <SiteLayout />,
    errorElement: <SiteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'rooms/:roomId', element: <RoomPage /> },
      { path: 'news', element: <NewsPage /> },
      { path: 'news/:postId', element: <PostPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  // "/" and other addresses without a language.
  { path: '*', element: <LanguageRedirect />, errorElement: <SiteError /> },
]
