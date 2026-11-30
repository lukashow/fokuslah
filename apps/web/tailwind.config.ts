import type { Config } from 'tailwindcss';
import baseConfig from '@fokuslah/tailwind-config';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './features/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
  presets: [baseConfig as Config],
  theme: {
    extend: {},
  },
  plugins: [],
};

export default config;
