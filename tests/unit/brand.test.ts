import { describe, expect, it, vi } from "vitest";
import { contrastRatio } from "@/slides/color";
import { imageInfo } from "@/lib/imageSize";
import { pickSiteColors, stylesheetLinks } from "@/lib/siteColors";
import { getStyle, logoBox, readableOn, STYLE_FAMILIES, type StyleTokens } from "@/slides/tokens";
import { styleFor } from "@/slides/measure";
import { sceneFor } from "@/export/pptx/layouts";
import { SAMPLE_SLIDES } from "@/slides/fixtures";

vi.mock("server-only", () => ({}));
const { isPublicAddress } = await import("@/lib/safeFetch");

const readable = (t: StyleTokens) => {
  for (const role of ["primary", "accent"] as const) {
    for (const bg of [t.colors.background, t.colors.surface]) expect(contrastRatio(t.colors[role], bg)).toBeGreaterThanOrEqual(4.5);
  }
};

describe("brand looks", () => {
  it("applies brand colours and font, kept readable in every family", () => {
    for (const family of Object.keys(STYLE_FAMILIES) as (keyof typeof STYLE_FAMILIES)[]) {
      // A pale yellow and a pale cyan would be unreadable as text anywhere light.
      const t = getStyle({ family, brand: { primary: "#FFE066", accent: "#7FFFD4", headingFont: "Playfair Display" } });
      readable(t);
      expect(t.fonts.heading.family).toBe("Playfair Display");
      expect(t.chart[0]).toBe(t.colors.primary);
      expect(t.colors.background).toBe(STYLE_FAMILIES[family].colors.background);
    }
  });

  it("keeps readable colours as they are and leaves unset ones to the family", () => {
    const t = getStyle({ family: "consulting", brand: { primary: "#1B4D3E" } });
    expect(t.colors.primary).toBe("#1B4D3E");
    expect(t.colors.accent).toBe(STYLE_FAMILIES.consulting.colors.accent);
    expect(contrastRatio(readableOn("#FFFFFF", ["#FFFFFF"], false), "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  });

  it("measures with the brand's heading font", () => {
    expect(styleFor("title", { family: "consulting", brand: { headingFont: "Playfair Display" } }).family).toBe("Playfair Display");
    expect(styleFor("body", { family: "consulting", brand: { headingFont: "Playfair Display" } }).family).toBe("Inter");
  });

  it("places the logo top right on title and closing slides, only when its bytes are embedded", () => {
    const box = logoBox({ width: 400, height: 100 });
    expect(box).toMatchObject({ w: 256, h: 64 });
    const title = SAMPLE_SLIDES.find((s) => s.type === "title")!;
    const logo = { url: "data:image/png;base64,AAAA", width: 400, height: 100 };
    expect(sceneFor(title, { family: "consulting", brand: { logo } }).shapes.filter((s) => s.kind === "image")).toHaveLength(1);
    expect(sceneFor(SAMPLE_SLIDES[2], { family: "consulting", brand: { logo } }).shapes.some((s) => s.kind === "image")).toBe(false);
    expect(sceneFor(title, { family: "consulting", brand: { logo: { ...logo, url: "/api/x" } } }).shapes.some((s) => s.kind === "image")).toBe(false);
  });
});

describe("imageInfo", () => {
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452000001900000006408060000001f15c489", "hex");
  it("reads PNG, JPEG and WebP sizes from the bytes", () => {
    expect(imageInfo(png)).toEqual({ type: "image/png", width: 400, height: 100 });
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x32, 0x00, 0xc8, 0x03, 0, 0, 0, 0, 0, 0]);
    expect(imageInfo(jpeg)).toEqual({ type: "image/jpeg", width: 200, height: 50 });
    const webp = Buffer.alloc(30);
    webp.write("RIFF", 0);
    webp.write("WEBP", 8);
    webp.write("VP8X", 12);
    webp.writeUIntLE(299, 24, 3);
    webp.writeUIntLE(99, 27, 3);
    expect(imageInfo(webp)).toEqual({ type: "image/webp", width: 300, height: 100 });
  });
  it("refuses SVG and anything else", () => {
    expect(imageInfo(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(imageInfo(Buffer.from("GIF89a"))).toBeNull();
  });
});

describe("pickSiteColors", () => {
  it("prefers theme-color, skips greys, and finds a distinct accent", () => {
    const html = `<head><meta name="theme-color" content="#5426E0"><style>body{color:#111;background:#fff}.btn{background:#5528e2}.tag{color:rgb(176, 58, 10)}a{color:#ccc}</style></head>`;
    const c = pickSiteColors(html, [".x{color:#B03A0A}"]);
    expect(c.primary).toBe("#5426E0");
    expect(c.accent).toBe("#B03A0A");
    expect(c.palette.every((h) => !["#111111", "#FFFFFF", "#CCCCCC"].includes(h))).toBe(true);
  });
  it("finds nothing on a grey page", () => {
    expect(pickSiteColors("<style>body{color:#333;background:#fafafa}</style>").primary).toBeNull();
  });
  it("lists same-origin stylesheets only", () => {
    const html = `<link rel="stylesheet" href="/a.css"><link rel=stylesheet href="https://cdn.other.com/b.css"><link rel="icon" href="/i.css">`;
    expect(stylesheetLinks(html, new URL("https://acme.com/x")).map(String)).toEqual(["https://acme.com/a.css"]);
  });
});

describe("isPublicAddress", () => {
  it("blocks private, loopback, link-local and metadata addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
    for (const ip of ["93.184.216.34", "1.1.1.1", "2606:4700:4700::1111"]) expect(isPublicAddress(ip), ip).toBe(true);
  });
});

