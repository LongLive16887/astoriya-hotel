import { useSyncExternalStore } from 'react'
import { todayIso } from './format'

const subscribe = () => () => {}

/**
 * Today in the visitor's time zone (YYYY-MM-DD), or '' while the page is still the server's
 * rendering: the server's calendar day can differ from the visitor's.
 */
export function useToday(): string {
  return useSyncExternalStore(subscribe, todayIso, () => '')
}
