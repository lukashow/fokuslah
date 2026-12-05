// Firebase's redirect resolver loads these scripts before opening the loopback iframe.
const emulatorBootstrap = [
  'https://apis.google.com/js/api.js',
  'https://apis.google.com/_/scs/abc-static/_/js/',
].join(' ');

/** First-party application origins, with narrow Firebase exceptions on auth documents only. */
export function contentSecurityPolicy(
  nonce: string,
  realtimeOrigin: string | undefined,
  dev: boolean,
  firebaseAuth = false,
  firebaseEmulatorUrl?: string,
): string {
  const emulator = dev && firebaseAuth ? firebaseEmulatorUrl : undefined;
  // Without strict-dynamic here the bootstrap is limited to its two sources,
  // instead of inheriting permission to load scripts from any origin.
  const scriptTrust = emulator ? emulatorBootstrap : "'strict-dynamic'";
  const connect = ["'self'"];
  if (realtimeOrigin) {
    const socket = new URL(realtimeOrigin);
    socket.protocol = socket.protocol === 'https:' ? 'wss:' : 'ws:';
    connect.push(realtimeOrigin, socket.origin);
  }
  if (emulator) connect.push(emulator);
  else if (firebaseAuth)
    connect.push(
      'https://identitytoolkit.googleapis.com',
      'https://securetoken.googleapis.com',
      'https://apis.google.com',
    );
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${scriptTrust} 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "worker-src 'self' blob:",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self'",
    `connect-src ${connect.join(' ')}`,
    emulator
      ? `frame-src 'self' ${emulator}`
      : firebaseAuth
        ? "frame-src 'self' https://accounts.google.com"
        : 'frame-src https://www.youtube-nocookie.com',
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
