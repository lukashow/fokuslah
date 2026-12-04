import { config as loadRootDotenv } from 'dotenv';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// pnpm runs filtered scripts with cwd = apps/extension, but env vars live in the
// single repo-root .env — load it explicitly. Real process env always wins.
loadRootDotenv({ path: '../../.env', quiet: true });

// Never send credentials to an insecure remote origin. Loopback defaults are for local builds.
function endpoint(name: string, fallback: string) {
  const url = new URL(process.env[name] ?? fallback);
  if (
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  )
    throw new Error('Invalid first-party endpoint: ' + name);
  return JSON.stringify(url.href.replace(/\/$/, ''));
}

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifestVersion: 3,
  dev: { server: { port: 3001 } },
  manifest: ({ browser }) => ({
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'extension@fokuslah.lukas.how',
              data_collection_permissions: {
                required: ['authenticationInfo', 'browsingActivity'],
              },
            },
          },
        }
      : {}),
    name: '__MSG_extensionName__',
    description: '__MSG_extensionDescription__',
    default_locale: 'en',
    permissions: ['storage', 'alarms', 'declarativeNetRequest', 'tabs'],
    optional_permissions: ['scripting', 'webNavigation'],
    host_permissions: ['<all_urls>'],
    web_accessible_resources: [{ resources: ['blocked.html'], matches: ['<all_urls>'] }],
    action: { default_title: '__MSG_extensionName__' },
    options_ui: { open_in_tab: true },
  }),
  vite: () => ({
    plugins: [tailwindcss()],
    define: {
      'import.meta.env.WXT_API_URL': endpoint(
        'WXT_API_URL',
        'https://fokuslah-api.lukas.how/api/v1',
      ),
      'import.meta.env.WXT_REALTIME_URL': endpoint(
        'WXT_REALTIME_URL',
        'https://fokuslah-api.lukas.how',
      ),
      'import.meta.env.WXT_WEB_APP_URL': endpoint(
        'WXT_WEB_APP_URL',
        'https://fokuslah.lukas.how',
      ),
    },
  }),
});
