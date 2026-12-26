// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "./index";

vi.mock("../../api/location", () => ({ getLocations: async () => [] }));

describe("home background loading", () => {
  let container: HTMLDivElement;
  let root: Root;
  let portrait: boolean;
  let reducedMotion: boolean;
  const poster = () => container.querySelector<HTMLImageElement>(".landing-poster")!;
  const video = () => container.querySelector("video")!;
  const fire = async (target: Element, type: string) => {
    await act(async () => { target.dispatchEvent(new Event(type)); });
  };

  beforeEach(async () => {
    portrait = false;
    reducedMotion = false;
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("aspect-ratio") ? portrait : reducedMotion,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
    container = document.createElement("div");
    root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Home />
        </MemoryRouter>,
      );
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("requests one scene after its poster and releases it when switching", async () => {
    expect(container.querySelectorAll("video")).toHaveLength(1);
    expect(container.querySelectorAll(".landing-video-stack img")).toHaveLength(1);
    expect(video().hasAttribute("src")).toBe(false);
    await fire(poster(), "load");
    const first = video();
    expect(first.src).toMatch(/golden\.mp4$/);
    expect(first.classList.contains("landing-video--active")).toBe(false);
    await fire(first, "playing");
    expect(first.classList.contains("landing-video--active")).toBe(true);
    await act(async () => {
      container.querySelectorAll<HTMLButtonElement>(".landing-video-switcher button")[1].click();
    });
    expect(first.hasAttribute("src")).toBe(false);
    expect(video().hasAttribute("src")).toBe(false);
    await fire(poster(), "load");
    expect(video().src).toMatch(/profile\.mp4$/);
  });

  it("uses the portrait source and restores the poster on a media error", async () => {
    portrait = true;
    await fire(poster(), "load");
    expect(video().src).toMatch(/golden-portrait\.mp4$/);
    await fire(video(), "playing");
    await fire(video(), "error");
    expect(video().classList.contains("landing-video--active")).toBe(false);
    expect(poster().hidden).toBe(false);
  });

  it("keeps the inline preview and tries playback if the poster fails", async () => {
    await fire(poster(), "error");
    expect(poster().hidden).toBe(true);
    expect(poster().parentElement!.style.backgroundImage).toContain("golden-preview");
    expect(video().play).toHaveBeenCalledOnce();
  });

  it("avoids downloading video for reduced motion", async () => {
    reducedMotion = true;
    await fire(poster(), "load");
    expect(video().hasAttribute("src")).toBe(false);
    expect(video().play).not.toHaveBeenCalled();
  });

  it("respects the browser's data saver", async () => {
    vi.stubGlobal("navigator", { connection: { saveData: true } });
    await fire(poster(), "load");
    expect(video().hasAttribute("src")).toBe(false);
  });

  it("waits for a visible tab then pauses and resumes the same video", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    await fire(poster(), "load");
    expect(video().hasAttribute("src")).toBe(false);
    const changeVisibility = async (isHidden: boolean) => {
      hidden.mockReturnValue(isHidden);
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    };
    await changeVisibility(false);
    const src = video().src;
    expect(src).toMatch(/golden\.mp4$/);
    await changeVisibility(true);
    expect(video().pause).toHaveBeenCalledTimes(2);
    await changeVisibility(false);
    expect(video().src).toBe(src);
    expect(video().play).toHaveBeenCalledTimes(2);
    expect(video().load).not.toHaveBeenCalled();
  });
});
