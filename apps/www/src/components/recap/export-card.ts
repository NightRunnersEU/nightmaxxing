import regular from "@fontsource/geist-mono/files/geist-mono-latin-400-normal.woff2?inline";
import semibold from "@fontsource/geist-mono/files/geist-mono-latin-600-normal.woff2?inline";
import { avatarFetchUrl, responseImageDataUrl } from "../../lib/favicon-svg";
import { getIdenticonGrid } from "../../lib/recap";
import { SITE_NAME } from "../../lib/site";
import { WRAPPED_FORMATS, type WrappedFormat, type WrappedSummary } from "../../lib/wrapped";
import { SCENE_FADE_START, sceneTime } from "../wrapped/ascii-scene";
import type { SceneId } from "../wrapped/scene-ids";
import { drawSceneFrame, loadScene, type SceneRect } from "../wrapped/scene-player";
import { SCENES } from "../wrapped/scenes";

/**
 * Turns a story slide or the card into a PNG, in the browser. Upstream's
 * Recap technique (an SVG `foreignObject` drawn onto a canvas), in two layers:
 * the ASCII scene is drawn first as vector dots at full resolution, then the
 * text on a transparent background over it. A cloned canvas would be blank.
 */

/** CSS pixels are scaled up by this much, so text is laid out as on a phone. */
const PIXEL_RATIO = 2.5;
/** Story slides export at 3:4, 1080 x 1440. */
const SLIDE = { height: 576, width: 432 };

// A standalone SVG has no access to the page's styles or external font files.
function exportStyles(): string | null {
  for (const sheet of Array.from(document.styleSheets)) {
    if (sheet.href && new URL(sheet.href).origin !== location.origin) continue;
    const rules = Array.from(sheet.cssRules);
    if (!rules.some((rule) => rule instanceof CSSStyleRule && rule.selectorText === ".tm-stage"))
      continue;
    const css = rules
      .filter((rule) => !(rule instanceof CSSFontFaceRule))
      .map((rule) => rule.cssText)
      .join("\n");
    const fonts = [
      [regular, 400],
      [semibold, 600],
    ]
      .map(
        ([url, weight]) =>
          `@font-face {font-family:"Geist Mono";font-weight:${weight};src:url("${url}") format("woff2")}`,
      )
      .join("\n");
    return `${css}\n${fonts}`;
  }
  return null;
}

/** The avatar as a data URL; an identicon in the accent colour when it cannot be fetched. */
async function avatarData(summary: WrappedSummary, accent: string): Promise<string | null> {
  const url = summary.avatarUrl && avatarFetchUrl(summary.avatarUrl);
  if (url) {
    const image = await fetch(url, { signal: AbortSignal.timeout(2500) })
      .then(responseImageDataUrl)
      .catch(() => null);
    if (image) return image;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 100;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = accent;
  getIdenticonGrid(summary.login).forEach((row, y) =>
    row.forEach((filled, x) => {
      if (filled) ctx.fillRect(x * 20, y * 20, 20, 20);
    }),
  );
  return canvas.toDataURL();
}

/**
 * A copy of `source` that needs nothing from the page: counters at their final
 * value (even mid-animation), the avatar inlined, no controls, and an empty
 * box where the scene goes, since that is drawn separately.
 */
function snapshot(source: HTMLElement, avatar: string | null): HTMLElement {
  const content = source.cloneNode(true) as HTMLElement;
  content.removeAttribute("data-leaving");
  content.removeAttribute("inert");
  for (const node of content.querySelectorAll<HTMLElement>("[data-count]")) {
    node.textContent = node.dataset["count"] ?? "";
  }
  for (const node of content.querySelectorAll("[data-interactive]")) {
    node.remove();
  }
  for (const scene of content.querySelectorAll<HTMLElement>("[data-scene]")) {
    scene.replaceChildren();
    scene.style.background = "transparent";
  }
  for (const image of content.querySelectorAll("img")) {
    if (avatar !== null && image.dataset["avatar"] !== undefined) image.src = avatar;
    else image.remove();
  }
  return content;
}

/** A slide in its stage, with who and where it is from underneath. */
function snapshotSlide(slide: HTMLElement, login: string, avatar: string | null): HTMLElement {
  const stage = document.createElement("div");
  stage.className = "wr-dark tm-stage wr-export-slide";
  const footer = document.createElement("footer");
  if (avatar) {
    const icon = document.createElement("img");
    icon.src = avatar;
    footer.append(icon);
  }
  const name = document.createElement("span");
  name.textContent = `@${login}`;
  const site = document.createElement("small");
  site.textContent = SITE_NAME;
  footer.append(name, site);
  stage.append(snapshot(slide, avatar), footer);
  return stage;
}

/** Where the scene box of `stage` lands when laid out at `size`. */
function measureScene(
  stage: HTMLElement,
  size: { height: number; width: number },
): SceneRect | null {
  const host = document.createElement("div");
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${size.width}px;height:${size.height}px;visibility:hidden`;
  host.className = "wr-export";
  host.append(stage);
  document.body.append(host);
  const box = stage.querySelector("[data-scene]")?.getBoundingClientRect();
  const origin = host.getBoundingClientRect();
  host.remove();

  return box === undefined || box.width === 0
    ? null
    : { height: box.height, width: box.width, x: box.x - origin.x, y: box.y - origin.y };
}

/** The scene on its own canvas, faded at the bottom exactly like `.wr-scene[data-fade]`. */
async function sceneLayer(id: SceneId, t: number, box: SceneRect): Promise<HTMLCanvasElement> {
  const scene = await loadScene(id);
  const layer = document.createElement("canvas");
  layer.width = Math.ceil(box.width * PIXEL_RATIO);
  layer.height = Math.ceil(box.height * PIXEL_RATIO);
  const ctx = layer.getContext("2d");
  if (ctx) {
    drawSceneFrame(ctx, scene, t, { height: layer.height, width: layer.width, x: 0, y: 0 });
    const fade = ctx.createLinearGradient(0, 0, 0, layer.height);
    fade.addColorStop(SCENE_FADE_START, "#000");
    fade.addColorStop(1, "transparent");
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, layer.width, layer.height);
  }
  return layer;
}

async function renderPng({
  name,
  scene,
  size,
  stage,
}: {
  name: string;
  /** The live scene element the picture continues from; null for a slide without one. */
  scene: HTMLElement | null;
  /** Layout size in CSS pixels; the PNG is `PIXEL_RATIO` times as big. */
  size: { height: number; width: number };
  stage: HTMLElement;
}): Promise<File | null> {
  const css = exportStyles();
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(size.width * PIXEL_RATIO);
  canvas.height = Math.round(size.height * PIXEL_RATIO);
  const ctx = canvas.getContext("2d");
  if (css === null || ctx === null) return null;

  const box = scene === null ? null : measureScene(stage, size);
  ctx.fillStyle = "#0c0c0e"; // .wr-dark's --background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const id = scene?.dataset["scene"] as SceneId | undefined;
  if (scene !== null && box !== null && id !== undefined && id in SCENES) {
    ctx.drawImage(
      await sceneLayer(id, sceneTime(scene), box),
      box.x * PIXEL_RATIO,
      box.y * PIXEL_RATIO,
    );
  }

  const root = document.createElement("div");
  root.className = "wr-export";
  root.style.cssText = `width:${size.width}px;height:${size.height}px`;
  const style = document.createElement("style");
  style.textContent = css;
  root.append(style, stage);
  const body = new XMLSerializer().serializeToString(root);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}"><foreignObject width="100%" height="100%">${body}</foreignObject></svg>`;
  const image = new Image();
  image.style.colorScheme = "dark";
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));

  return blob === null ? null : new File([blob], name, { type: "image/png" });
}

function accentOf(element: HTMLElement): string {
  return getComputedStyle(element).getPropertyValue("--accent").trim() || "#6fe3a0";
}

/** One story slide as a 3:4 PNG. The last slide is the card itself, exported as the card. */
async function renderSlide(slide: HTMLElement, summary: WrappedSummary): Promise<File | null> {
  const card = slide.querySelector<HTMLElement>("[data-card-format]");
  if (card !== null) return renderCard(card, summary);
  const avatar = await avatarData(summary, accentOf(slide));

  return renderPng({
    name: `nightmaxxing-${summary.year}-${summary.login}-${slide.dataset["card"]}.png`,
    scene: slide.querySelector<HTMLElement>("[data-scene]"),
    size: SLIDE,
    stage: snapshotSlide(slide, summary.login, avatar),
  });
}

/** The card as a PNG of its format's size. */
async function renderCard(card: HTMLElement, summary: WrappedSummary): Promise<File | null> {
  const format = card.dataset["cardFormat"] as WrappedFormat;
  const { height, width } = WRAPPED_FORMATS[format];
  const stage = document.createElement("div");
  stage.className = "wr-card-box";
  stage.append(snapshot(card, null));

  return renderPng({
    name: `nightmaxxing-${summary.year}-${summary.login}-${format}.png`,
    scene: card.querySelector<HTMLElement>("[data-scene]"),
    size: { height: height / PIXEL_RATIO, width: width / PIXEL_RATIO },
    stage,
  });
}

/** Whether saving goes through the iOS share sheet, the only way into Photos. */
function savesThroughShareSheet(): boolean {
  // iPadOS can identify as desktop Safari even though downloads still go to Files.
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

async function saveImage(file: File): Promise<void> {
  if (savesThroughShareSheet()) {
    // Share only the PNG so the iOS share sheet offers Save Image.
    const data = { files: [file] };
    try {
      if (navigator.share && navigator.canShare?.(data)) {
        await navigator.share(data);
        return;
      }
    } catch (error) {
      // Respect cancellation. If sharing failed, fall back to the usual download.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export { renderCard, renderSlide, saveImage, savesThroughShareSheet, snapshot, snapshotSlide };
