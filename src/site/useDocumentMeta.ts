import { useContext, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useContent } from '../content/context'
import { useLang } from '../i18n/useLang'
import { splitLangPath } from '../lib/paths'
import { HeadContext, syncHead, type PageHead } from './head'

/**
 * Sets the page title and description; without a title the home page texts are used.
 * `more` adds the picture for link previews and marks news posts as articles.
 */
export function useDocumentMeta(title?: string, description?: string, more: Pick<PageHead, 'image' | 'type'> = {}) {
  const { t } = useTranslation()
  const lang = useLang()
  const { settings } = useContent()
  const { pathname } = useLocation()
  const collector = useContext(HeadContext)
  const { image, type } = more

  const head: PageHead = {
    title: title ? `${title} — ${settings.hotelName}` : t('meta.title'),
    description: description?.trim() || t('meta.description'),
    image,
    type,
  }
  // On the server there are no effects: the page's head is noted while it renders.
  collector?.setHead(head)

  useEffect(() => {
    syncHead({ title: head.title, description: head.description }, lang, splitLangPath(pathname).page)
  }, [head.title, head.description, lang, pathname])
}

/** Marks the page being rendered as missing, so that the server answers 404. */
export function useNotFound() {
  useContext(HeadContext)?.setNotFound()
}
