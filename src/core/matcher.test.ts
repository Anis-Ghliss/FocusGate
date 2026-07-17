import { describe, expect, it } from 'vitest'
import { hostnameOf, matchBlocked, normalizePattern, patternMatches } from './matcher'

describe('normalizePattern', () => {
  it('accepts bare domains', () => {
    expect(normalizePattern('reddit.com')).toBe('reddit.com')
  })
  it('accepts wildcards', () => {
    expect(normalizePattern('*.youtube.com')).toBe('*.youtube.com')
  })
  it('strips protocol, path, port and www', () => {
    expect(normalizePattern('https://www.Reddit.com/r/all?x=1')).toBe('reddit.com')
    expect(normalizePattern('example.com:8080')).toBe('example.com')
  })
  it('rejects garbage', () => {
    expect(normalizePattern('')).toBeNull()
    expect(normalizePattern('not a domain')).toBeNull()
    expect(normalizePattern('..')).toBeNull()
  })
  it('accepts single-label hosts like localhost', () => {
    expect(normalizePattern('localhost')).toBe('localhost')
  })
})

describe('patternMatches', () => {
  it('wildcard matches apex and subdomains', () => {
    expect(patternMatches('*.youtube.com', 'youtube.com')).toBe(true)
    expect(patternMatches('*.youtube.com', 'www.youtube.com')).toBe(true)
    expect(patternMatches('*.youtube.com', 'music.youtube.com')).toBe(true)
    expect(patternMatches('*.youtube.com', 'notyoutube.com')).toBe(false)
  })
  it('plain pattern matches apex and www only', () => {
    expect(patternMatches('reddit.com', 'reddit.com')).toBe(true)
    expect(patternMatches('reddit.com', 'www.reddit.com')).toBe(true)
    expect(patternMatches('reddit.com', 'old.reddit.com')).toBe(false)
  })
  it('does not match lookalike suffixes', () => {
    expect(patternMatches('x.com', 'phx.com')).toBe(false)
  })
})

describe('hostnameOf / matchBlocked', () => {
  it('extracts hostnames from http(s) only', () => {
    expect(hostnameOf('https://www.YouTube.com/watch?v=1')).toBe('www.youtube.com')
    expect(hostnameOf('chrome://extensions')).toBeNull()
    expect(hostnameOf('not a url')).toBeNull()
  })
  it('returns the matching pattern', () => {
    const patterns = ['*.youtube.com', 'reddit.com']
    expect(matchBlocked('https://music.youtube.com/', patterns)).toBe('*.youtube.com')
    expect(matchBlocked('https://www.reddit.com/r/all', patterns)).toBe('reddit.com')
    expect(matchBlocked('https://news.ycombinator.com/', patterns)).toBeNull()
  })
})
