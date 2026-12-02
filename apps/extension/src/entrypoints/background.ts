import { defineBackground } from 'wxt/utils/define-background';
import { startBackground } from '../shared/runtime';

export default defineBackground(() =>
  startBackground({
    apiUrl: import.meta.env.WXT_API_URL,
    realtimeUrl: import.meta.env.WXT_REALTIME_URL,
    webUrl: import.meta.env.WXT_WEB_APP_URL,
    firefox: import.meta.env.BROWSER === 'firefox',
  }),
);
