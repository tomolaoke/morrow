import { Badge } from "@/components/ui/badge";

/**
 * Flags a source (or a commitment derived from one) whose text came from OCR
 * rather than a direct read of the document.
 *
 * Evidence grounding checks that an AI quote appears in the source text, but
 * for an OCR'd image the "source text" is already an interpretation — a
 * misread digit passes grounding just as cleanly as a correct one, because
 * grounding only proves the model didn't invent the quote. This badge is
 * what keeps that gap visible instead of letting an OCR error inherit the
 * same confidence as a direct PDF parse.
 */
export function OcrBadge() {
  return (
    <Badge tone="warn" title="This text was read from a photo by OCR, not parsed directly from a document — double-check any figures against the original image.">
      Read from a photo — check figures
    </Badge>
  );
}
