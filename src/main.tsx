import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import '@fontsource-variable/cormorant-garamond/wght.css'
import '@fontsource-variable/cormorant-garamond/wght-italic.css'
import '@fontsource-variable/manrope/wght.css'
import './styles/tokens.css'
import './styles/base.css'
import './site/site.css'
import App from './App'
import { PageDataContext, readPageData } from './content/pageData'

// After a new release the old code chunks are gone; reload once to get the fresh version.
window.addEventListener('vite:preloadError', () => {
  try {
    const last = Number(sessionStorage.getItem('astoria:chunk-reload') ?? 0)
    if (Date.now() - last < 60_000) return
    sessionStorage.setItem('astoria:chunk-reload', String(Date.now()))
  } catch {
    return
  }
  window.location.reload()
})

const container = document.getElementById('root')!
// Pages come from the server already rendered, with their content next to the HTML: take them
// over as they are. Without it (the admin panel, development) the page is built here.
const data = readPageData()
const app = (
  <StrictMode>
    <PageDataContext.Provider value={data}>
      <App />
    </PageDataContext.Provider>
  </StrictMode>
)
if (data) hydrateRoot(container, app)
else createRoot(container).render(app)
