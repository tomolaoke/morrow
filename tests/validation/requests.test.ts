import { describe, expect, it } from "vitest";
import { classifyFile } from "@/lib/validation/requests";

describe("classifyFile", () => {
  it.each([
    ["bill.txt", "text/plain", "text"],
    ["notes.md", "text/markdown", "text"],
    ["data.csv", "text/csv", "text"],
    ["config.json", "application/json", "text"],
    ["feed.xml", "application/xml", "text"],
    ["page.html", "text/html", "text"],
    ["page.htm", "text/html", "text"],
    ["contract.pdf", "application/pdf", "pdf"],
    [
      "offer.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "docx",
    ],
    [
      "budget.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "spreadsheet",
    ],
    ["legacy.xls", "application/vnd.ms-excel", "spreadsheet"],
  ])("classifies %s as %s", (name, mime, expected) => {
    expect(classifyFile(name, mime)).toBe(expected);
  });

  it.each([
    ["scan.png", "image/png"],
    ["photo.jpg", "image/jpeg"],
    ["screenshot.webp", "image/webp"],
  ])("classifies %s as image — OCR's extraction path, gated on config", (name, mime) => {
    // classifyFile has no opinion on whether OCR_SPACE_API_KEY is actually
    // set; /api/extract checks that and falls back to the same honest
    // "not available" response an unrecognised format gets either way.
    expect(classifyFile(name, mime)).toBe("image");
  });

  it.each([
    ["old.doc", "application/msword"],
    ["deck.pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  ])("accepts %s but marks it unextractable", (name, mime) => {
    expect(classifyFile(name, mime)).toBe("unextractable");
  });

  it.each([
    ["photo.heic", "image/heic"],
    ["photo.heif", "image/heif"],
  ])(
    "accepts %s but marks it unextractable — a real photo format OCR.space cannot read",
    (name, mime) => {
      expect(classifyFile(name, mime)).toBe("unextractable");
    },
  );

  it("rejects only audio and video — the one real boundary", () => {
    expect(classifyFile("clip.mp4", "video/mp4")).toBeNull();
    expect(classifyFile("song.mp3", "audio/mpeg")).toBeNull();
    expect(classifyFile("voice.wav", "audio/wav")).toBeNull();
    expect(classifyFile("clip.unknownext", "video/quicktime")).toBeNull();
  });

  it("accepts a completely unrecognised format rather than refusing it", () => {
    // "Upload broadly, extract what's realistic, say so honestly about the
    // rest" — an unknown extension is not audio/video, so it is captured.
    expect(classifyFile("archive.zip", "application/zip")).toBe("unextractable");
    expect(classifyFile("notes.pages", "application/x-iwork-pages-sffpages")).toBe(
      "unextractable",
    );
  });

  it("prefers extension over an inconsistent MIME type", () => {
    // Browsers frequently report .md as application/octet-stream.
    expect(classifyFile("notes.md", "application/octet-stream")).toBe("text");
  });

  it("falls back to MIME type when the extension is unrecognised", () => {
    expect(classifyFile("upload", "application/pdf")).toBe("pdf");
    expect(classifyFile("upload", "image/png")).toBe("image");
  });
});
