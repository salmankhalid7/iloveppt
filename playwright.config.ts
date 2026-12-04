import { defineConfig } from "@playwright/test";

const PORT = 3100;

/**
 * Visual regression tests: every layout × style family and every sample-deck
 * slide, screenshotted from a production build and compared with approved
 * snapshots in tests/visual/__snapshots__.
 *
 *   npm run test:visual            # compare
 *   npm run test:visual:update     # approve new snapshots after an intended change
 */
export default defineConfig({
  testDir: "tests/visual",
  snapshotPathTemplate: "{testDir}/__snapshots__/{arg}{ext}",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  },
  expect: {
    toHaveScreenshot: {
      // Rendering is deterministic on one OS + Chromium build, so allow no
      // changed pixels: even a 16px-wider accent bar (~128px) must fail.
      // `threshold` still ignores sub-perceptual colour noise per pixel.
      maxDiffPixels: 0,
      animations: "disabled",
    },
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/render/deck/pitch/0`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
