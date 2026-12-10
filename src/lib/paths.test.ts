import { describe, expect, it } from 'vitest'
import { localPath, splitLangPath } from './paths'

describe('localPath', () => {
  it('puts the language in front', () => {
    expect(localPath('ru')).toBe('/ru')
    expect(localPath('en', '/')).toBe('/en')
    expect(localPath('uz', '/rooms/family-room')).toBe('/uz/rooms/family-room')
  })
})

describe('splitLangPath', () => {
  it('takes the language off the address', () => {
    expect(splitLangPath('/ru')).toEqual({ lang: 'ru', page: '/' })
    expect(splitLangPath('/ru/')).toEqual({ lang: 'ru', page: '/' })
    expect(splitLangPath('/en/rooms/family-room')).toEqual({ lang: 'en', page: '/rooms/family-room' })
  })

  it('leaves addresses without a language as they are', () => {
    expect(splitLangPath('/')).toEqual({ lang: null, page: '/' })
    expect(splitLangPath('/rooms/x')).toEqual({ lang: null, page: '/rooms/x' })
    // Two letters that are not a language of the site, and words that only start like one.
    expect(splitLangPath('/de/rooms')).toEqual({ lang: null, page: '/de/rooms' })
    expect(splitLangPath('/rules')).toEqual({ lang: null, page: '/rules' })
  })
})
