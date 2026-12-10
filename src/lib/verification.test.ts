import { describe, expect, it } from 'vitest'
import { isVerificationCode, verificationCode } from './verification'

describe('verificationCode', () => {
  it('takes the code out of a pasted tag', () => {
    expect(verificationCode('<meta name="google-site-verification" content="abc_DEF-123" />')).toBe('abc_DEF-123')
    expect(verificationCode("<meta name='yandex-verification' content='0123456789abcdef'>")).toBe('0123456789abcdef')
  })

  it('keeps a bare code', () => {
    expect(verificationCode('  abc_DEF-123 ')).toBe('abc_DEF-123')
  })
})

describe('isVerificationCode', () => {
  it('accepts only what can be a code', () => {
    expect(isVerificationCode('abc_DEF-123')).toBe(true)
    expect(isVerificationCode('"><script>')).toBe(false)
    expect(isVerificationCode('')).toBe(false)
  })
})
