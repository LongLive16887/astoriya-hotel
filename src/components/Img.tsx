import { useState, useSyncExternalStore, type ImgHTMLAttributes } from 'react'
import { builtinSrcSet } from '../content/builtinImages'

const subscribe = () => () => {}

/**
 * <img> that fades in once loaded instead of popping in line by line.
 * With `sizes`, built-in photos also offer their smaller copy to phones.
 */
export function Img({ className = '', onLoad, loading = 'lazy', src, sizes, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  // In a page rendered by the server the browser starts loading the photo before this code runs
  // and its load event may be missed: such photos are shown as they are, without the fade.
  const fromServer = useSyncExternalStore(subscribe, () => false, () => true)
  const [loaded, setLoaded] = useState(fromServer)
  const srcSet = sizes && src ? builtinSrcSet(src) : undefined
  return (
    <img
      decoding="async"
      loading={loading}
      {...props}
      src={src}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      className={`img ${loaded ? 'is-loaded' : ''} ${className}`}
      onLoad={(event) => {
        setLoaded(true)
        onLoad?.(event)
      }}
    />
  )
}
