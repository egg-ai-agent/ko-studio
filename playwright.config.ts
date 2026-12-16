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
    command: 'vite build && vite preview --port 4175',
    url: baseURL,
    reuseExistingServer: false,
  },
})
