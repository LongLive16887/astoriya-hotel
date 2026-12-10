import { describe, expect, it } from 'vitest'
import { i18nFor, parseAcceptLanguage, pickLanguage } from './index'

describe('pickLanguage', () => {
  it('prefers the saved choice', () => {
    expect(pickLanguage('uz', ['en-US'])).toBe('uz')
    expect(pickLanguage('de', ['en-US'])).toBe('en')
  })

  it('takes the first language of the browser that the site has', () => {
    expect(pickLanguage(null, ['fr-FR', 'ru-RU', 'en'])).toBe('ru')
    expect(pickLanguage(null, ['uz-Latn-UZ'])).toBe('uz')
  })

  it('shows Russian to readers from neighbouring countries and English to everyone else', () => {
    expect(pickLanguage(null, ['kk-KZ'])).toBe('ru')
    expect(pickLanguage(null, ['de-DE', 'fr'])).toBe('en')
    expect(pickLanguage(null, [])).toBe('en')
  })

  it('shows Russian when no language is named at all', () => {
    expect(pickLanguage(undefined, null)).toBe('ru')
  })
})

describe('parseAcceptLanguage', () => {
  it('orders languages by weight', () => {
    expect(parseAcceptLanguage('ru;q=0.5, en-US, uz;q=0.9, *;q=0.1')).toEqual(['en-US', 'uz', 'ru'])
    expect(parseAcceptLanguage('en;q=0')).toEqual([])
  })

  it('tells a missing header from an empty list', () => {
    expect(parseAcceptLanguage(undefined)).toBeNull()
    expect(parseAcceptLanguage('  ')).toBeNull()
  })
})

describe('i18nFor', () => {
  it('gives each language its own dictionary at once', () => {
    expect(i18nFor('ru').t('nav.rooms')).toBe('Номера')
    expect(i18nFor('en').t('nav.rooms')).toBe('Rooms')
    expect(i18nFor('uz').language).toBe('uz')
    expect(i18nFor('ru').t('units.guests', { count: 3 })).toBe('3 гостя')
  })
})
