import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import { Img } from '../../components/Img'
import { paragraphs, tr } from '../../content/localized'
import { normalizePost } from '../../content/normalize'
import { usePageData } from '../../content/pageData'
import type { Post } from '../../content/types'
import { usePosts } from '../../content/usePosts'
import { useLang } from '../../i18n/useLang'
import { formatDate } from '../../lib/format'
import { fetchPost } from '../../lib/publicApi'
import { PostCard } from '../sections/PostCard'
import { useDocumentMeta } from '../useDocumentMeta'
import { NotFoundView } from './NotFoundView'
import { SiteLink } from '../SiteLink'
import './pages.css'

/** Looks the post up in the loaded list first; older posts come with the page or are fetched one by one. */
function usePost(id: string): Post | null | undefined {
  const posts = usePosts()
  const fromList = posts?.find((p) => p.id === id)
  const fromPage = usePageData()?.post
  const [fetched, setFetched] = useState<{ id: string; post: Post | null } | null>(() =>
    fromPage ? { id: fromPage.id, post: fromPage.data === null ? null : normalizePost(fromPage.id, fromPage.data) } : null,
  )
  const listLoaded = posts !== null
  const known = fetched?.id === id

  useEffect(() => {
    if (fromList || !listLoaded || known) return
    let active = true
    fetchPost(id)
      .catch(() => null)
      .then((post) => {
        if (active) setFetched({ id, post })
      })
    return () => {
      active = false
    }
  }, [id, fromList, listLoaded, known])

  if (fromList) return fromList
  if (!listLoaded) return undefined
  return fetched?.id === id ? fetched.post : undefined
}

export function PostPage() {
  const { postId = '' } = useParams()
  const { t } = useTranslation()
  const lang = useLang()
  const post = usePost(postId)
  const posts = usePosts()

  useDocumentMeta(
    post ? tr(post.title, lang) : post === null ? t('news.notFound') : undefined,
    post ? tr(post.excerpt, lang) : undefined,
    post ? { image: post.image || undefined, type: 'article' } : undefined,
  )

  if (post === undefined) {
    return (
      <div className="page post-page" aria-busy="true">
        <div className="container post-page__inner">
          <div className="skeleton skeleton--title" />
          <div className="skeleton skeleton--cover" />
        </div>
      </div>
    )
  }

  if (post === null) {
    return <NotFoundView title={t('news.notFound')} text={t('news.notFoundText')} />
  }

  const others = (posts ?? []).filter((p) => p.id !== post.id).slice(0, 3)

  return (
    <article className="page post-page">
      <div className="container post-page__inner">
        <SiteLink to="/news" className="post-page__back">
          <ArrowLeft size={16} />
          {t('news.pageTitle')}
        </SiteLink>
        <header className="post-page__header">
          {post.date && (
            <time className="post-card__date" dateTime={post.date} suppressHydrationWarning>
              {formatDate(post.date, lang)}
            </time>
          )}
          <h1 className="h-section">{tr(post.title, lang)}</h1>
          {tr(post.excerpt, lang) && <p className="lead">{tr(post.excerpt, lang)}</p>}
        </header>
        {post.image && (
          <div className="post-page__cover">
            <Img src={post.image} alt={tr(post.title, lang)} loading="eager" sizes="(max-width: 860px) 92vw, 820px" />
          </div>
        )}
        <div className="prose post-page__body">
          {paragraphs(tr(post.body, lang)).map((text, i) => (
            <p key={i}>{text}</p>
          ))}
        </div>
      </div>

      {others.length > 0 && (
        <section className="section section--sand post-page__others" aria-labelledby="other-posts">
          <div className="container">
            <h2 id="other-posts" className="h-section post-page__others-title">
              {t('news.other')}
            </h2>
            <div className="posts-grid">
              {others.map((p) => (
                <PostCard key={p.id} post={p} />
              ))}
            </div>
          </div>
        </section>
      )}
    </article>
  )
}
