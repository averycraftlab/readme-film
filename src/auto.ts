import type { Page } from "playwright";
import YAML from "yaml";
import type { Step, Storyboard } from "./types.js";

export interface DiscoveredElement {
  selector: string;
  label: string;
}

export interface Discovered {
  title: string;
  heading: string;
  buttons: DiscoveredElement[];
  tabs: DiscoveredElement[];
  inputs: DiscoveredElement[];
  toggles: DiscoveredElement[];
  links: DiscoveredElement[];
  hasCommandPalette: boolean;
}

export async function discoverPage(page: Page): Promise<Discovered> {
  return page.evaluate(() => {
    const visible = (el: Element): boolean => {
      const rect = el.getBoundingClientRect();
      if (rect.width < 12 || rect.height < 12) return false;
      if (rect.top < 0 || rect.top > window.innerHeight * 0.92) return false;
      if (rect.left < 0 || rect.left > window.innerWidth * 0.95) return false;
      const style = window.getComputedStyle(el);
      return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0.1;
    };

    const escapeIdent = (val: string) => val.replace(/([^a-zA-Z0-9_-])/g, "\\$1");

    const bestSelector = (el: Element): string => {
      if (el.id) return `#${escapeIdent(el.id)}`;
      const testId = el.getAttribute("data-testid");
      if (testId) return `[data-testid="${testId}"]`;
      const aria = el.getAttribute("aria-label");
      if (aria && aria.length <= 40) {
        const tag = el.tagName.toLowerCase();
        const q = `${tag}[aria-label="${aria.replace(/"/g, '\\"')}"]`;
        if (document.querySelectorAll(q).length === 1) return q;
      }
      const tag = el.tagName.toLowerCase();
      const parent = el.parentElement;
      if (parent) {
        const same = [...parent.children].filter((c) => c.tagName === el.tagName);
        const idx = same.indexOf(el) + 1;
        if (parent.id) {
          return `#${escapeIdent(parent.id)} > ${tag}:nth-of-type(${idx})`;
        }
      }
      const all = [...document.querySelectorAll(tag)];
      const idx = all.indexOf(el) + 1;
      return `${tag}:nth-of-type(${idx})`;
    };

    const textOf = (el: Element): string =>
      (el.textContent || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 36);

    const tabs = [...document.querySelectorAll("[role='tab'], [data-tab], .tab")]
      .filter(visible)
      .slice(0, 3)
      .map((el) => ({ selector: bestSelector(el), label: textOf(el) }));

    const tabSet = new Set(tabs.map((t) => t.selector));

    const buttons = [...document.querySelectorAll("button, [role='button'], input[type='submit'], a.cta, a.btn")]
      .filter(visible)
      .map((el) => ({ selector: bestSelector(el), label: textOf(el) }))
      .filter((item) => !tabSet.has(item.selector))
      .slice(0, 4);

    const inputs = [...document.querySelectorAll("input:not([type='hidden']):not([type='checkbox']):not([type='radio']):not([type='submit']), textarea")]
      .filter(visible)
      .slice(0, 2)
      .map((el) => ({ selector: bestSelector(el), label: textOf(el) }));

    const toggles = [...document.querySelectorAll("[role='switch'], input[type='checkbox'], [data-toggle]")]
      .filter(visible)
      .slice(0, 2)
      .map((el) => ({ selector: bestSelector(el), label: textOf(el) }));

    const links = [...document.querySelectorAll("nav a[href], header a[href], a[href]")]
      .filter(visible)
      .slice(0, 3)
      .map((el) => ({ selector: bestSelector(el), label: textOf(el) }));

    const kbdTexts = [...document.querySelectorAll("kbd, [data-hotkey]")]
      .map((el) => (el.textContent || el.getAttribute("data-hotkey") || "").toLowerCase())
      .join(" ");
    const hasCommandPalette = /⌘\s*k|cmd\+?k|ctrl\+?k|meta\+k/.test(kbdTexts);

    const heading =
      document.querySelector("h1, h2")?.textContent?.replace(/\s+/g, " ").trim() ||
      document.title ||
      "Product demo";

    return {
      title: document.title || heading,
      heading,
      buttons,
      tabs,
      inputs,
      toggles,
      links,
      hasCommandPalette,
    };
  });
}

export function autoStoryboard(discovered: Discovered, caption?: string): Step[] {
  const steps: Step[] = [];
  const lead = (caption || discovered.heading || "A 15-second studio demo").slice(0, 48);
  steps.push({ kind: "caption", text: lead, position: "bottom" });
  steps.push({ kind: "pause", seconds: 0.95 });

  // 1. Interact with search/text input if present
  if (discovered.inputs[0]) {
    steps.push({ kind: "click", selector: discovered.inputs[0].selector });
    steps.push({
      kind: "type",
      selector: discovered.inputs[0].selector,
      text: "Ship studio README demo",
      delay: 36,
      clear: true,
    });
  }

  // 2. Switch a tab or click primary control, then spring-zoom into the active state
  const focusTarget = discovered.tabs[1] ?? discovered.buttons[0] ?? discovered.toggles[0] ?? discovered.tabs[0];
  if (focusTarget) {
    steps.push({ kind: "hover", selector: focusTarget.selector });
    steps.push({ kind: "click", selector: focusTarget.selector });
    steps.push({ kind: "caption", text: "Interactive details, framed automatically", position: "bottom" });
    steps.push({
      kind: "zoom",
      selector: focusTarget.selector,
      scale: 1.42,
      duration: 0.65,
    });
    steps.push({ kind: "pause", seconds: 0.75 });
    steps.push({ kind: "zoom", scale: 1, duration: 0.55 });
  }

  // 3. Fire command palette hotkey if detected, otherwise interact with a second control
  if (discovered.hasCommandPalette) {
    steps.push({ kind: "hotkey", keys: ["Meta", "K"], hold: 0.85 });
    steps.push({ kind: "pause", seconds: 0.7 });
    steps.push({ kind: "press", key: "Escape", hold: 0.45 });
  } else if (discovered.toggles[0] && discovered.toggles[0].selector !== focusTarget?.selector) {
    steps.push({ kind: "click", selector: discovered.toggles[0].selector });
  } else if (discovered.buttons[1]) {
    steps.push({ kind: "click", selector: discovered.buttons[1].selector });
  } else if (discovered.links[0]) {
    steps.push({ kind: "hover", selector: discovered.links[0].selector });
  }

  steps.push({ kind: "caption", text: "Recorded with readme-film", position: "bottom" });
  steps.push({ kind: "pause", seconds: 1.1 });
  steps.push({ kind: "hideCaption" });
  steps.push({ kind: "pause", seconds: 0.35 });
  return steps;
}

function stepToYaml(step: Step): Record<string, unknown> {
  switch (step.kind) {
    case "goto":
      return { goto: step.url };
    case "wait":
      return { wait: step.ms };
    case "pause":
      return { pause: step.seconds };
    case "click":
      return { click: step.selector };
    case "hover":
      return { hover: step.selector };
    case "run":
      return { run: step.command };
    case "hideCaption":
      return { hideCaption: true };
    case "hotkey":
      return { hotkey: step.keys.join("+") };
    case "press":
      return { press: step.key };
    case "scroll":
      return step.selector ? { scroll: { selector: step.selector, y: step.y } } : { scroll: step.y };
    case "type":
      return { type: { selector: step.selector, text: step.text, delay: step.delay } };
    case "zoom":
      return {
        zoom: {
          ...(step.selector ? { selector: step.selector } : {}),
          scale: step.scale,
          duration: step.duration,
        },
      };
    case "caption":
      return step.position === "top"
        ? { caption: { text: step.text, position: "top" } }
        : { caption: step.text };
  }
}

export function serializeStoryboardYaml(board: Storyboard): string {
  const doc: Record<string, unknown> = {
    name: board.name ?? "auto-demo",
    type: board.type,
    theme: board.theme,
    ...(board.frame && board.frame !== "window" ? { frame: board.frame } : {}),
    ...(board.url ? { url: board.url } : {}),
    ...(board.title ? { title: board.title } : {}),
    width: board.width,
    fps: board.fps,
    ...(board.maxMb !== undefined ? { maxMb: board.maxMb } : {}),
    steps: board.steps.map(stepToYaml),
  };
  return `# Auto-generated by readme-film — customize steps and re-run: npx -y github:averycraftlab/readme-film\n${YAML.stringify(doc)}`;
}
