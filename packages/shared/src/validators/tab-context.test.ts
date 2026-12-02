import { expect, it, vi } from 'vitest';
import { isReviewedTabContext, lookupPublicTabRoute, reviewedTabContext } from './tab-context';

it.each([
  'https://www.youtube.com/watch?v=abcdefghijk',
  'https://en.wikipedia.org/wiki/Linear_algebra',
  'https://github.com/explore',
  'https://stackoverflow.com/questions',
  'https://www.reddit.com/r/popular/',
])('returns only known categorical values, never user text', (url) => {
  const result = reviewedTabContext(url, () => 'Alice secret assignment');
  expect(isReviewedTabContext(result)).toBe(true);
  expect(result).not.toHaveProperty('title');
  expect(isReviewedTabContext({ ...result, title: 'personal title' })).toBe(false);
  expect(isReviewedTabContext({ ...result, url })).toBe(false);
});

it.each([
  'https://github.com/settings',
  'https://github.com/explore?token=private',
  'https://en.wikipedia.org/wiki/User:Example',
  'https://www.reddit.com/r/private/',
  'https://stackoverflow.com.evil.invalid/questions',
  'https://www.youtube.com/watch?v=abcdefghijk&key=secret',
])('omits non-audited routes without reading titles', (url) => {
  const title = vi.fn();
  expect(lookupPublicTabRoute(url)).toBeNull();
  expect(reviewedTabContext(url, title)).toBeNull();
  expect(title).not.toHaveBeenCalled();
});

it('permits only the public label for that exact route', () => {
  const ctx = reviewedTabContext('https://github.com/explore', () => 'Explore GitHub');
  expect(ctx?.title).toBe('Explore GitHub');
  expect(isReviewedTabContext(ctx)).toBe(true);
  expect(isReviewedTabContext({ ...ctx, title: 'Wikipedia' })).toBe(false);
});
