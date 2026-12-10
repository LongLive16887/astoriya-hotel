/**
 * The code from a site verification tag. Search consoles show the whole tag,
 * <meta name="google-site-verification" content="CODE" />, and people paste it as it is.
 */
export function verificationCode(pasted: string): string {
  const text = pasted.trim()
  return /content\s*=\s*["']([^"']*)["']/i.exec(text)?.[1].trim() ?? text
}

/** Codes are letters, digits, "-" and "_"; anything else is not put into the page. */
export const isVerificationCode = (code: string) => /^[A-Za-z0-9_-]{6,120}$/.test(code)
