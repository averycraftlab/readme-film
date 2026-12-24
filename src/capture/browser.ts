import { existsSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import type { Rect } from "../types.js";
import { FilmError } from "../util.js";

const CHROME_CANDIDATES = [
  process.env.README_FILM_CHROME,
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter((value): value is string => Boolean(value));

export interface BrowserSession {
  browser: Browser;
  context: BrowserContext;
  page: Page;
  close: () => Promise<void>;
}

export async function launchBrowser(): Promise<Browser> {
  const args = ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none", "--hide-scrollbars"];
  try {
    return await chromium.launch({ headless: true, args });
  } catch (bundledError) {
    for (const executablePath of CHROME_CANDIDATES) {
      if (!existsSync(executablePath)) continue;
      try {
        return await chromium.launch({ headless: true, executablePath, args });
      } catch {
        // try the next candidate
      }
    }
    const hint = bundledError instanceof Error ? bundledError.message : String(bundledError);
    throw new FilmError(
      `Could not launch Chromium. Install Playwright browsers with "npx playwright install chromium" or set README_FILM_CHROME.\n${hint}`,
    );
  }
}

export async function openPage(options: {
  width: number;
  height: number;
  scale: number;
  colorScheme?: "light" | "dark";
}): Promise<BrowserSession> {
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: options.width, height: options.height },
    deviceScaleFactor: options.scale,
    colorScheme: options.colorScheme ?? "light",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  return {
    browser,
    context,
    page,
    close: async () => {
      await context.close();
      await browser.close();
    },
  };
}

export async function screenshotPage(page: Page): Promise<Buffer> {
  return page.screenshot({ type: "png", animations: "disabled" });
}

export async function selectorBox(
  page: Page,
  selector: string,
): Promise<Rect & { cx: number; cy: number }> {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: "visible", timeout: 10_000 });
  const box = await locator.boundingBox();
  if (!box) {
    throw new FilmError(`Selector is not visible: ${selector}`);
  }
  return {
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
    cx: box.x + box.width / 2,
    cy: box.y + box.height / 2,
  };
}

export async function selectorCenter(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = await selectorBox(page, selector);
  return { x: box.cx, y: box.cy };
}
