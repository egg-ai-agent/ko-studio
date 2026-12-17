import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4175'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    baseURL,
    channel: process.env.KO_CHROMIUM ? undefined : 'chrome',
    reducedMotion: 'reduce',
  },
  webServer: {
    // Keep the owner's preview assets available while testing a separate build.
    command: 'vite build --outDir node_modules/.ko-test && vite preview --outDir node_modules/.ko-test --port 4175 --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: false,
  },
})
