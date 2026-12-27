import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ build: { target: ['chrome111', 'firefox120'] } }),
  manifest: ({ browser }) => ({
    name: 'MangaFit - Comic & Webtoon Resizer',
    description: 'Easily scale and fit images or comic panels on any website.',
    version: '0.3.0',

    permissions: browser === 'chrome' ? ['storage', 'activeTab', 'favicon'] : ['storage', 'activeTab'],
    host_permissions: ['<all_urls>'],

    browser_specific_settings: browser === 'firefox' ? {
      gecko_android: { strict_min_version: '120.0' },
      gecko: {
        id: '{9f606be8-8ef5-4958-8d77-3f6dbc65033b}',
        data_collection_permissions: {
          required: ['none']
        }
      }
    } : undefined,
  }),
});