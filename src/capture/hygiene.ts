import type { Page } from "playwright";
import { FilmError } from "../util.js";

export interface PageHygieneOptions {
  clean?: boolean;
  hide?: string[];
  waitFor?: string;
  timeoutMs?: number;
}

export interface PageHygieneResult {
  dismissedConsent: boolean;
  hiddenSelectors: string[];
}

const CLEAN_NOISE_SELECTORS = [
  "#onetrust-banner-sdk",
  "#onetrust-consent-sdk",
  "#CybotCookiebotDialog",
  "#CybotCookiebotDialogBodyUnderlay",
  ".intercom-lightweight-app",
  ".intercom-namespace",
  "#intercom-container",
  "#crisp-chatbox",
  ".crisp-client",
  "#drift-widget",
  "#drift-frame-controller",
  "#hubspot-messages-iframe-container",
  ".cookie-banner",
  "[class*='cookie-banner' i]",
  "[id*='cookie-banner' i]",
  "[id*='cookie-consent' i]",
  "[class*='cookie-consent' i]",
  "[role='dialog'][aria-label*='cookie' i]",
  "[role='dialog'][aria-label*='consent' i]",
];

const CONSENT_BUTTON_SELECTORS = [
  "#onetrust-accept-btn-handler",
  "#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll",
  "[id*='cookie' i] button",
  "[class*='cookie' i] button",
  "[id*='consent' i] button",
  "[class*='consent' i] button",
];

const CONSENT_TEXT_RE = /^(accept|accept all|i agree|agree|allow|allow all|got it|ok|okay|dismiss|close|reject|decline|continue)/i;

export async function applyPageHygiene(
  page: Page,
  options: PageHygieneOptions = {},
): Promise<PageHygieneResult> {
  const timeoutMs = options.timeoutMs ?? 15_000;
  let dismissedConsent = false;
  const hiddenSelectors: string[] = [];

  // 1. Wait for web fonts to settle (bounded so offline/slow font CDNs never stall)
  await page
    .evaluate(async () => {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise((resolve) => setTimeout(resolve, 3500)),
        ]);
      }
    })
    .catch(() => {});

  // 2. If --clean, safely dismiss cookie consent banners (buttons only, never <a> links)
  if (options.clean) {
    dismissedConsent = await page
      .evaluate(
        ({ selectors, pattern }) => {
          const re = new RegExp(pattern, "i");
          for (const sel of selectors) {
            const nodes = document.querySelectorAll(sel);
            for (const el of nodes) {
              if (el.tagName.toLowerCase() !== "button") continue;
              const rect = el.getBoundingClientRect();
              if (rect.width < 10 || rect.height < 10) continue;
              const text = (el.textContent || el.getAttribute("aria-label") || "").trim();
              if (text && text.length <= 40 && re.test(text)) {
                (el as HTMLButtonElement).click();
                return true;
              }
            }
          }
          return false;
        },
        { selectors: CONSENT_BUTTON_SELECTORS, pattern: CONSENT_TEXT_RE.source },
      )
      .catch(() => false);

    if (dismissedConsent) {
      await page.waitForTimeout(160);
    }

    // Inject clean studio CSS (hide common chat widgets / cookie banners + smooth font rendering)
    const cleanCss = `
html, body {
  -webkit-font-smoothing: antialiased !important;
  -moz-osx-font-smoothing: grayscale !important;
}
${CLEAN_NOISE_SELECTORS.join(",\n")} {
  display: none !important;
  visibility: hidden !important;
  opacity: 0 !important;
  pointer-events: none !important;
}
`;
    await page.addStyleTag({ content: cleanCss }).catch(() => {});
  }

  // 3. Apply explicit --hide selectors
  const customHide = (options.hide ?? []).map((s) => s.trim()).filter(Boolean);
  if (customHide.length > 0) {
    hiddenSelectors.push(...customHide);
    const hideCss = `${customHide.join(",\n")} {
  display: none !important;
  visibility: hidden !important;
  opacity: 0 !important;
  pointer-events: none !important;
}`;
    await page.addStyleTag({ content: hideCss });
  }

  // 4. Wait for --wait-for selector to be visible before frame 0
  if (options.waitFor) {
    try {
      await page.locator(options.waitFor).first().waitFor({ state: "visible", timeout: timeoutMs });
    } catch {
      throw new FilmError(`Timed out after ${timeoutMs}ms waiting for selector to become visible: ${options.waitFor}`);
    }
  }

  return { dismissedConsent, hiddenSelectors };
}
