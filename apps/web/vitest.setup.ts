/**
 * jsdom does not implement ResizeObserver, which Radix primitives (for example
 * the shared Checkbox) use to measure their content.
 */
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = ResizeObserverMock as typeof ResizeObserver;
}
