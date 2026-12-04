import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { sceneFor } from "@/export/pptx/layouts";
import type { Shape, TextShape } from "@/export/pptx/scene";
import { exportDeckToPptx, fontFace, numberFormat } from "@/export/pptx/write";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { SAMPLE_DECKS } from "@/slides/samples";
import { StyleFamilySchema, type Slide, type StyleFamily } from "@/slides/schema";
import { CANVAS, CONTENT } from "@/slides/tokens";

const ALL: [string, Slide, StyleFamily][] = [
  ...SAMPLE_DECKS.flatMap(({ slug, deck }) => deck.slides.map((s) => [`${slug}/${s.id}`, s, deck.styleFamily] as [string, Slide, StyleFamily])),
  ...StyleFamilySchema.options.flatMap((f) => SAMPLE_SLIDES.map((s) => [`gallery-${f}/${s.id}`, s, f] as [string, Slide, StyleFamily])),
];

/** Undo XML escaping so slide XML can be compared with plain text. */
const unxml = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\u2011/g, "-"); // headings use non-breaking hyphens (keepHyphens)

const texts = (shapes: Shape[]) => shapes.filter((s): s is TextShape => s.kind === "text");
const norm = (s: string) => s.replace(/‑/g, "-").toLowerCase();

describe("scene geometry (every sample and gallery slide)", () => {
  it.each(ALL)("%s keeps text inside the margins", (_name, slide, family) => {
    for (const t of texts(sceneFor(slide, family).shapes)) {
      expect(t.x, t.field).toBeGreaterThanOrEqual(CONTENT.x - 0.5);
      expect(t.x + t.w, t.field).toBeLessThanOrEqual(CONTENT.x + CONTENT.width + 0.5);
      expect(t.y, t.field).toBeGreaterThanOrEqual(CONTENT.y - 0.5);
      expect(t.y + t.h, t.field).toBeLessThanOrEqual(CONTENT.y + CONTENT.height + 0.5);
    }
  });

  it.each(ALL)("%s has no overlapping text boxes", (_name, slide, family) => {
    const ts = texts(sceneFor(slide, family).shapes);
    for (let i = 0; i < ts.length; i++) {
      for (let j = i + 1; j < ts.length; j++) {
        const a = ts[i];
        const b = ts[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        expect(ox > 1 && oy > 1, `${a.field} overlaps ${b.field}`).toBe(false);
      }
    }
  });

  it.each(ALL)("%s exports every visible text field", (_name, slide, family) => {
    const scene = sceneFor(slide, family);
    const all = norm(texts(scene.shapes).flatMap((t) => t.paragraphs).join("\n"));
    const want: string[] = [];
    const walk = (v: unknown, k: string) => {
      if (["id", "type", "sourceRefs", "notes", "variant", "chart", "presenter", "date"].includes(k)) return;
      if (typeof v === "string") want.push(v);
      else if (Array.isArray(v)) v.forEach((x) => walk(x, ""));
      else if (v && typeof v === "object") Object.entries(v).forEach(([kk, vv]) => walk(vv, kk));
    };
    walk(slide, "");
    for (const w of want) expect(all).toContain(norm(w));
    if (slide.type === "chart_takeaway") expect(scene.shapes.some((s) => s.kind === "chart")).toBe(true);
  });

  it("full-bleed backgrounds cover the canvas exactly", () => {
    const divider = SAMPLE_SLIDES.find((s) => s.type === "section_divider")!;
    const bg = sceneFor(divider, "consulting").shapes[0];
    expect(bg).toMatchObject({ kind: "rect", x: 0, y: 0, w: CANVAS.width, h: CANVAS.height, fill: "primary" });
  });

  it("bullets stay one text box of bulleted paragraphs", () => {
    const compare = SAMPLE_SLIDES.find((s) => s.type === "two_column_compare")!;
    const boxes = texts(sceneFor(compare, "consulting").shapes).filter((t) => t.bullet);
    expect(boxes).toHaveLength(2);
    expect(boxes[0].paragraphs.length).toBeGreaterThan(1);
  });
});

describe("helpers", () => {
  it("maps weights to PowerPoint face names", () => {
    expect(fontFace("Inter", 400)).toEqual({ face: "Inter", bold: false });
    expect(fontFace("Inter", 600)).toEqual({ face: "Inter SemiBold", bold: false });
    expect(fontFace("Playfair Display", 700)).toEqual({ face: "Playfair Display", bold: true });
  });

  it("builds Excel number formats that match on-screen values", () => {
    expect(numberFormat([1.2, 3.6], "$M")).toBe('"$"#,##0.0"M";-"$"#,##0.0"M";');
    expect(numberFormat([41, 36], "%")).toBe('#,##0"%";-#,##0"%";');
    expect(numberFormat([820, 1710])).toBe("#,##0;-#,##0;");
    expect(numberFormat([5200], "users")).toBe('#,##0" users";-#,##0" users";');
  });
});

describe("exportDeckToPptx", () => {
  it("writes a real, editable PowerPoint file for each sample deck", async () => {
    for (const { deck } of SAMPLE_DECKS) {
      const zip = await JSZip.loadAsync(await exportDeckToPptx(deck));
      const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
      expect(slides).toHaveLength(deck.slides.length);

      const charts = Object.keys(zip.files).filter((f) => /^ppt\/charts\/chart\d+\.xml$/.test(f));
      expect(charts).toHaveLength(deck.slides.filter((s) => s.type === "chart_takeaway").length);

      const xml = unxml((await Promise.all(slides.map((f) => zip.file(f)!.async("string")))).join("\n"));
      // Text is live text in text boxes, not images.
      expect(xml).toContain('<p:cNvSpPr txBox="1"/>');
      expect(xml).not.toContain("<p:pic>");
      // Fonts are named, with semibold as its own face.
      expect(xml).toMatch(/typeface="(Inter|Playfair Display) SemiBold"/);
      // Every slide title made it into the file.
      for (const s of deck.slides) if ("title" in s && s.title) expect(xml).toContain(s.title.split(" ")[0]);
    }
  });

  it("uses real bullets for lists", async () => {
    const consulting = SAMPLE_DECKS.find((d) => d.slug === "consulting-report")!.deck;
    const zip = await JSZip.loadAsync(await exportDeckToPptx(consulting));
    const compareIndex = consulting.slides.findIndex((s) => s.type === "two_column_compare") + 1;
    const slideXml = unxml(await zip.file(`ppt/slides/slide${compareIndex}.xml`)!.async("string"));
    expect(slideXml.match(/<a:buChar char="▪"/g)).toHaveLength(6);
  });

  it("puts speaker notes in the notes page", async () => {
    const deck = { title: "T", styleFamily: "consulting" as const, slides: [{ ...SAMPLE_SLIDES[2], notes: "Pause here for questions" }] };
    const zip = await JSZip.loadAsync(await exportDeckToPptx(deck));
    const notes = await zip.file("ppt/notesSlides/notesSlide1.xml")!.async("string");
    expect(notes).toContain("Pause here for questions");
  });
});
