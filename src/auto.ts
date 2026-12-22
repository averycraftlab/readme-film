import type { Page } from "playwright";
import type { Step } from "./types.js";

interface Discovered {
  title: string;
  heading: string;
  buttons: string[];
  inputs: string[];
  links: string[];
}

export async function discoverPage(page: Page): Promise<Discovered> {
  return page.evaluate(() => {
    const visible = (el: Element) => {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 8 && rect.height > 8;
    };
    const cssPath = (el: Element, index: number, attr: string) => {
      const id = el.getAttribute("id");
      if (id) return `#${CSS.escape(id)}`;
      el.setAttribute("data-readme-film", `${attr}-${index}`);
      return `[data-readme-film="${attr}-${index}"]`;
    };
    const buttons = [...document.querySelectorAll("button, [role='button'], input[type='submit']")]
      .filter(visible)
      .slice(0, 4)
      .map((el, i) => cssPath(el, i, "btn"));
    const inputs = [...document.querySelectorAll("input:not([type='hidden']):not([type='submit']), textarea")]
      .filter(visible)
      .slice(0, 2)
      .map((el, i) => cssPath(el, i, "input"));
    const links = [...document.querySelectorAll("a[href]")]
      .filter(visible)
      .slice(0, 3)
      .map((el, i) => cssPath(el, i, "link"));
    const heading = document.querySelector("h1, h2")?.textContent?.trim() || document.title || "Product demo";
    return { title: document.title, heading, buttons, inputs, links };
  });
}

export function autoStoryboard(discovered: Discovered, caption?: string): Step[] {
  const steps: Step[] = [];
  const lead = caption || discovered.heading || "A 15-second studio demo";
  steps.push({ kind: "caption", text: lead.slice(0, 48), position: "bottom" });
  steps.push({ kind: "pause", seconds: 1.1 });

  if (discovered.inputs[0]) {
    steps.push({ kind: "click", selector: discovered.inputs[0] });
    steps.push({
      kind: "type",
      selector: discovered.inputs[0],
      text: "Ship the README demo",
      delay: 40,
      clear: true,
    });
  }
  if (discovered.buttons[0]) {
    steps.push({ kind: "hover", selector: discovered.buttons[0] });
    steps.push({ kind: "click", selector: discovered.buttons[0] });
    steps.push({ kind: "caption", text: "Every action stays in frame", position: "bottom" });
    steps.push({
      kind: "zoom",
      selector: discovered.buttons[0],
      scale: 1.28,
      duration: 0.65,
    });
    steps.push({ kind: "pause", seconds: 0.8 });
    steps.push({ kind: "zoom", scale: 1, duration: 0.55 });
  }
  if (discovered.buttons[1]) {
    steps.push({ kind: "click", selector: discovered.buttons[1] });
  } else if (discovered.links[0]) {
    steps.push({ kind: "hover", selector: discovered.links[0] });
  }
  steps.push({ kind: "scroll", y: 220 });
  steps.push({ kind: "caption", text: "Recorded with readme-film", position: "bottom" });
  steps.push({ kind: "pause", seconds: 1.3 });
  steps.push({ kind: "hideCaption" });
  steps.push({ kind: "pause", seconds: 0.4 });
  return steps;
}
