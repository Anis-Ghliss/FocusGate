/**
 * Hostname pattern matching for the blocklist.
 *
 * Patterns are bare hostnames with an optional leading wildcard:
 *   "*.youtube.com"  matches youtube.com and every subdomain
 *   "reddit.com"     matches reddit.com and www.reddit.com (the www alias is
 *                    treated as the same site; any other subdomain is not)
 */

/** Cleans user input into a canonical pattern, or null if it isn't one. */
export function normalizePattern(input: string): string | null {
  let p = input.trim().toLowerCase()
  if (!p) return null
  p = p.replace(/^https?:\/\//, '')
  p = p.replace(/[/?#].*$/, '')
  p = p.replace(/:\d+$/, '')
  p = p.replace(/^www\./, '')
  if (!/^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(p)) return null
  return p
}

export function hostnameOf(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return u.hostname.toLowerCase()
  } catch {
    return null
  }
}

export function patternMatches(pattern: string, hostname: string): boolean {
  if (pattern.startsWith('*.')) {
    const base = pattern.slice(2)
    return hostname === base || hostname.endsWith('.' + base)
  }
  return hostname === pattern || hostname === 'www.' + pattern
}

/** Returns the first pattern that matches the URL's hostname, or null. */
export function matchBlocked(url: string, patterns: string[]): string | null {
  const host = hostnameOf(url)
  if (!host) return null
  for (const pattern of patterns) {
    if (patternMatches(pattern, host)) return pattern
  }
  return null
}
