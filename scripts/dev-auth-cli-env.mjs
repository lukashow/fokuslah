const allowed = new Set([
  'PATH',
  'SYSTEMROOT',
  'COMSPEC',
  'TEMP',
  'TMP',
  'HOME',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'JAVA_HOME',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
]);

export function firebaseCliEnv(env, windows = process.platform === 'win32') {
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => {
      if (windows) return allowed.has(key.toUpperCase());
      return allowed.has(key) && key !== 'SYSTEMROOT' && key !== 'COMSPEC';
    }),
  );
}
