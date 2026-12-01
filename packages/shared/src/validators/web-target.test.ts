import { describe, expect, it } from 'vitest';
import {
  normalizeRegistrableDomain as domain,
  normalizeYoutubeVideoId as video,
} from './web-target';

describe('offline registrable domains (AC-SCR-07 / AC-ADM-03)', () => {
  it.each([
    ['https://www.YouTube.com/watch?v=x', 'youtube.com'],
    [' HTTPS://YouTube.com/ ', 'youtube.com'],
    ['news.service.EXAMPLE.co.uk:443/path', 'example.co.uk'],
    ['https://sub.bücher.de./', 'xn--bcher-kva.de'],
    ['docs.tenant.github.io', 'tenant.github.io'],
    ['x.city.kawasaki.jp', 'city.kawasaki.jp'],
  ])('%s normalizes to %s', (raw, value) => expect(domain(raw)).toBe(value));
  it.each([
    'co.uk',
    'github.io',
    'localhost',
    '127.0.0.1',
    '[::1]',
    'https://a@b.com/',
    'ftp://example.com',
    'javascript:alert(1)',
    '//evil.com',
    'https:///evil.com',
    'foo.invalid',
    'a..com',
    '-foo.com',
    'b_a.com',
    'a'.repeat(64) + '.com',
    'a.'.repeat(130) + 'com',
    'bad host.com',
    'https://a.com\\@evil.com',
  ])('rejects %s', (raw) => expect(domain(raw)).toBeNull());
});
describe('YouTube metadata never retains an external URL', () => {
  const id = 'dQw4w9WgXcQ';
  it.each([
    id,
    'https://www.youtube.com/watch?v=' + id,
    'https://youtu.be/' + id + '?t=10',
    'https://m.youtube.com/shorts/' + id,
  ])('accepts %s', (raw) => expect(video(raw)).toBe(id));
  it.each([
    'https://youtube.com.evil.test/watch?v=' + id,
    'https://x@youtube.com/watch?v=' + id,
    'https://youtu.be/two/' + id,
    'javascript:alert(1)',
    'https://youtube.com/watch?v=short',
  ])('rejects %s', (raw) => expect(video(raw)).toBeNull());
});
