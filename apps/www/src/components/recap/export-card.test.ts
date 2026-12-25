// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { snapshotSlide } from "./export-card";
import { saveImage } from "./save-image";

it("exports the complete counter value without changing the live slide", () => {
  const stage = document.createElement("div");
  stage.innerHTML =
    '<button>Pause</button><section class="tm-card" data-card="total"><span data-count="157.12B"><span>40.2B</span></span><svg><rect /></svg></section>';
  const slide = stage.querySelector("section")!;
  const snapshot = snapshotSlide(slide, "alice", null);
  expect(snapshot.querySelector("section")?.textContent).toBe("157.12B");
  expect(snapshot.querySelector("button")).toBeNull();
  expect(snapshot.querySelector("rect")).not.toBeNull();
  expect(slide.textContent).toBe("40.2B");
  expect(slide.querySelector("footer")).toBeNull();
});

it("embeds the profile photo and handle on the left and the site name on the right", () => {
  const slide = document.createElement("section");
  slide.innerHTML = '<img data-avatar="" src="https://avatars.githubusercontent.com/u/1"/>';
  const avatar = "data:image/png;base64,aW1hZ2U=";
  const snapshot = snapshotSlide(slide, "alice", avatar);
  const footer = snapshot.querySelector("footer")!;
  expect(footer.firstElementChild?.getAttribute("src")).toBe(avatar);
  expect(footer.querySelector("span")?.textContent).toBe("@alice");
  expect(footer.lastElementChild?.textContent).toBe("maxxing.nrght.eu");
  expect(snapshot.querySelector("section img")?.getAttribute("src")).toBe(avatar);
});

it("renders the login as literal text and strips external images on fallback", () => {
  const slide = document.createElement("section");
  slide.innerHTML = '<img data-avatar="" src="https://example.com/remote.png"/>';
  const snapshot = snapshotSlide(slide, "<b>login</b>", null);
  expect(snapshot.querySelector("b,img")).toBeNull();
  expect(snapshot.querySelector("footer span")?.textContent).toBe("@<b>login</b>");
});

it("leaves the scene to be drawn separately and drops on-screen controls", () => {
  const slide = document.createElement("section");
  slide.innerHTML =
    '<div data-scene="earthrise" style="background-color: #030408"><img src="/assets/earthrise.svg"/><canvas></canvas></div><button data-interactive="">Customize</button>';
  const snapshot = snapshotSlide(slide, "alice", "data:image/png;base64,aW1hZ2U=");
  const scene = snapshot.querySelector<HTMLElement>("[data-scene]");

  // Its box stays, to be measured; a cloned canvas would be blank and the
  // avatar must never land in the scene's place.
  expect(scene?.childElementCount).toBe(0);
  expect(scene?.style.background).toBe("transparent");
  expect(snapshot.querySelector("section button")).toBeNull();
  expect(snapshot.className).toContain("wr-dark");
  expect(slide.querySelector("canvas")).not.toBeNull();
});

describe("saving a Wrapped PNG", () => {
  const file = new File(["image"], "nightmaxxing-2026-alice-total.png", { type: "image/png" });

  function mockDownload() {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:recap");
    return vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    { userAgent: "iPhone", platform: "iPhone", maxTouchPoints: 5 },
    { userAgent: "Macintosh", platform: "MacIntel", maxTouchPoints: 5 },
  ])("shares only the image on iOS reporting $userAgent", async (device) => {
    const share = vi.fn();
    const canShare = vi.fn(() => true);
    vi.stubGlobal("navigator", { ...device, canShare, share });
    const click = mockDownload();

    await saveImage(file);
    expect(canShare).toHaveBeenCalledWith({ files: [file] });
    expect(share).toHaveBeenCalledWith({ files: [file] });
    expect(click).not.toHaveBeenCalled();
  });

  it("leaves the recap alone when the user cancels the share sheet", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("Cancelled", "AbortError"));
    vi.stubGlobal("navigator", { userAgent: "iPhone", canShare: () => true, share });
    const click = mockDownload();

    await saveImage(file);
    expect(click).not.toHaveBeenCalled();
  });

  it.each([
    { userAgent: "iPhone" },
    { userAgent: "iPad", canShare: () => false, share: vi.fn() },
    {
      userAgent: "Macintosh",
      platform: "MacIntel",
      maxTouchPoints: 0,
      canShare: () => true,
      share: vi.fn(),
    },
  ])("downloads normally on $userAgent without iOS image sharing", async (device) => {
    vi.stubGlobal("navigator", device);
    const click = mockDownload();

    await saveImage(file);
    if (device.share) expect(device.share).not.toHaveBeenCalled();
    expect(click.mock.contexts[0]).toMatchObject({ download: file.name, href: "blob:recap" });
  });

  it("downloads the PNG if Safari blocks sharing after the tap expires", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("Expired", "NotAllowedError"));
    vi.stubGlobal("navigator", { userAgent: "iPhone", canShare: () => true, share });
    const click = mockDownload();

    await saveImage(file);
    expect(share).toHaveBeenCalledOnce();
    expect(click.mock.contexts[0]).toMatchObject({ download: file.name, href: "blob:recap" });
  });
});
