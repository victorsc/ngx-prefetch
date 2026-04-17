import { PlaywrightTestConfig } from '@playwright/test';
const config: PlaywrightTestConfig = {
  use: {
    viewport: { width: 1280, height: 720 },
    ignoreHTTPSErrors: true
  },
  testDir: './specs',
  testIgnore: ['**/benchmark.spec.ts'],
  webServer: {
    command: 'npm --prefix .. run start:test-server',
    port: 8080,
    reuseExistingServer: !process.env['CI'],
    timeout: 15_000
  }
};
export default config;
