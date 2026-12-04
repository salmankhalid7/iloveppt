import { expect, test } from "@playwright/test";
import { ALL_TARGETS } from "../../src/app/render/targets";
import { STYLE_FAMILIES } from "../../src/slides/tokens";

// One test per slide: every layout in every style family, plus every slide of
// the three sample decks. Fails if a slide looks different from its approved
// snapshot (layout shift, wrong colour, missing text, font fallback, ...).
for (const target of ALL_TARGETS) {
  test(target.name, async ({ page }) => {
    await page.goto(target.path);
    await page.evaluate(() => document.fonts.ready);

    // Guard against approving a snapshot rendered in a fallback font.
    const { heading, body } = STYLE_FAMILIES[target.family].fonts;
    for (const font of [heading.family, body.family]) {
      expect(await page.evaluate((f) => document.fonts.check(`28px "${f}"`), font), `${font} loaded`).toBe(true);
    }

    await expect(page.locator("[data-slide-id]")).toHaveScreenshot(`${target.name}.png`);
  });
}
