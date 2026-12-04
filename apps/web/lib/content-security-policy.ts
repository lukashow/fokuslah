/** First-party application origins only; no wildcard/CDN permission for scripts or connections. */
export function contentSecurityPolicy(
  nonce: string,
  realtimeOrigin: string | undefined,
  dev: boolean,
  firebaseAuth = false,
): string {
  const connect = ["'self'"];
  if (realtimeOrigin) {
    const socket = new URL(realtimeOrigin);
    socket.protocol = socket.protocol === 'https:' ? 'wss:' : 'ws:';
    connect.push(realtimeOrigin, socket.origin);
  }
  if (firebaseAuth)
    connect.push(
      'https://identitytoolkit.googleapis.com',
      'https://securetoken.googleapis.com',
      'https://apis.google.com',
    );
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "worker-src 'self' blob:",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self'",
    `connect-src ${connect.join(' ')}`,
    firebaseAuth
      ? "frame-src 'self' https://accounts.google.com"
      : 'frame-src https://www.youtube-nocookie.com',
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
