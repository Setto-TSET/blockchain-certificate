import { useCallback, useState, type ImgHTMLAttributes, type SyntheticEvent } from 'react'

/**
 * <img> that fades in when it has loaded (web-quality #1). The parent keeps the space and shows its own
 * placeholder background, so nothing jumps. An image already in the cache is complete on mount and shows at once.
 */
export function Img({ className = '', onLoad, loading = 'lazy', ...rest }: ImgHTMLAttributes<HTMLImageElement>) {
  const [state, setState] = useState<'wait' | 'fade' | 'instant'>('wait')
  const ref = useCallback((el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth > 0) setState((s) => (s === 'wait' ? 'instant' : s))
  }, [])
  const loaded = (e: SyntheticEvent<HTMLImageElement>) => {
    setState((s) => (s === 'wait' ? 'fade' : s))
    onLoad?.(e)
  }
  return (
    <img ref={ref} loading={loading} decoding="async" {...rest} onLoad={loaded}
      data-loaded={state !== 'wait'} data-instant={state === 'instant'} className={`img-fade ${className}`} />
  )
}
