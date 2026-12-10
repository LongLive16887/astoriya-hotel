import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { RouteError } from './components/RouteError'
import { Splash } from './components/Splash'
import { i18nFor } from './i18n'
import { siteRoutes } from './routes'

// The admin panel is downloaded only when someone opens /admin.
const AdminApp = lazy(() => import('./admin/AdminApp'))

const router = createBrowserRouter([
  {
    path: '/admin/*',
    // The admin panel is in Russian whatever language the site was last shown in.
    element: (
      <I18nextProvider i18n={i18nFor('ru')}>
        <Suspense fallback={<Splash />}>
          <AdminApp />
        </Suspense>
      </I18nextProvider>
    ),
    errorElement: <RouteError lang="ru" />,
  },
  ...siteRoutes,
])

export default function App() {
  return <RouterProvider router={router} />
}
