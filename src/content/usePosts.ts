import { useEffect, useState } from 'react'
import { readCache, writeCache } from '../lib/cache'
import { fetchPublishedPosts } from '../lib/publicApi'
import { normalizePost } from './normalize'
import { usePageData } from './pageData'
import type { Post } from './types'

const CACHE_KEY = 'posts'

/** How many posts one request brings; the news page loads more on demand. */
export const POSTS_PAGE_SIZE = 24

// One request per page load, shared by every component that shows news.
let request: Promise<Post[]> | null = null

function loadPosts(): Promise<Post[]> {
  request ??= fetchPublishedPosts(POSTS_PAGE_SIZE).then((posts) => {
    writeCache(CACHE_KEY, posts)
    return posts
  })
  return request
}

const toPosts = (raw: unknown[]): Post[] => raw.map((p) => normalizePost(String((p as { id?: unknown } | null)?.id ?? ''), p))

function cachedPosts(): Post[] | null {
  const cached = readCache<unknown[]>(CACHE_KEY)
  return Array.isArray(cached) ? toPosts(cached) : null
}

/** Published news, newest first. `null` while the first request is in flight. */
export function usePosts(): Post[] | null {
  // A page rendered by the server brings the newest posts along.
  const fromPage = usePageData()?.posts
  const [posts, setPosts] = useState<Post[] | null>(() => (fromPage ? toPosts(fromPage) : cachedPosts()))

  useEffect(() => {
    let active = true
    if (fromPage) request ??= Promise.resolve(toPosts(fromPage))
    loadPosts()
      .then((fresh) => {
        if (active) setPosts(fresh)
      })
      .catch((error: unknown) => {
        console.warn('Could not load news.', error)
        request = null
        if (active) setPosts((current) => current ?? [])
      })
    return () => {
      active = false
    }
  }, [fromPage])

  return posts
}

/** Published news for the news page: the first page from usePosts, then older ones on request. */
export function usePostPages() {
  const first = usePosts()
  const [older, setOlder] = useState<Post[]>([])
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  // The first page may be refreshed after older pages were loaded; do not show a post twice.
  const posts = first && [...first, ...older.filter((p) => !first.some((f) => f.id === p.id))]
  const hasMore = !done && posts !== null && posts.length >= POSTS_PAGE_SIZE

  const loadMore = async () => {
    const last = posts?.at(-1)
    if (!last || loading) return
    setLoading(true)
    try {
      const page = await fetchPublishedPosts(POSTS_PAGE_SIZE, last)
      setOlder((current) => [...current, ...page])
      if (page.length < POSTS_PAGE_SIZE) setDone(true)
    } catch (error) {
      // The button stays, so the visitor can try again.
      console.warn('Could not load more news.', error)
    } finally {
      setLoading(false)
    }
  }

  return { posts, hasMore, loading, loadMore }
}
