/** Public first-party APK links shared by QR codes and direct download buttons. */
export const ANDROID_APK_URLS = {
  standard: 'https://fokuslah.lukas.how/downloads/android-latest?edition=standard',
  extended: 'https://fokuslah.lukas.how/downloads/android-latest',
} as const;

export type AndroidEdition = keyof typeof ANDROID_APK_URLS;
