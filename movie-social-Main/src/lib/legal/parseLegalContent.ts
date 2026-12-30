export type LegalBlock =
  | { type: "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] };

export type LegalSection = {
  heading: string;
  blocks: LegalBlock[];
};

function isNumberedSection(line: string) {
  return /^\d+\.\s+/.test(line);
}

function isSubsectionTitle(line: string) {
  if (!line || line.length > 90) return false;
  if (isNumberedSection(line)) return false;
  if (/^https?:\/\//i.test(line)) return false;
  if (line === line.toUpperCase() && line.length > 12) return true;
  if (!line.endsWith(".") && !line.endsWith(":") && !line.endsWith("?")) return true;
  if (line.endsWith(":") && line.length < 70) return true;
  return false;
}

function looksLikeListItem(line: string) {
  return line.length <= 140 && (line.endsWith(".") || line.endsWith(";"));
}

function joinParagraph(lines: string[]) {
  return lines.join(" ").replace(/\s+/g, " ").trim();
}

function splitContactRunOn(line: string): string[] {
  const split = line.split(/(?=Website:|Website owner:|Contact email:)/i).map((s) => s.trim()).filter(Boolean);
  return split.length > 1 ? split : [line];
}

export function parseLegalContent(body: string, documentTitle: string): {
  lastUpdated: string | null;
  sections: LegalSection[];
} {
  const rawLines = body
    .trim()
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  let index = 0;
  const titleKey = documentTitle.toLowerCase().replace(/&/g, "and");
  if (rawLines[index] && rawLines[index].toLowerCase().replace(/&/g, "and").includes(titleKey.split(" ")[0])) {
    index += 1;
  }

  let lastUpdated: string | null = null;
  if (rawLines[index]?.toLowerCase().startsWith("last updated:")) {
    lastUpdated = rawLines[index];
    index += 1;
  }

  const sections: LegalSection[] = [];
  let currentHeading: string | null = null;
  let buffer: string[] = [];

  function flushBuffer() {
    if (!currentHeading) return;
    const section: LegalSection = { heading: currentHeading, blocks: [] };
    const lines = buffer.flatMap((line) => splitContactRunOn(line));
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      if (isSubsectionTitle(line)) {
        let j = i + 1;
        const listItems: string[] = [];
        while (j < lines.length && looksLikeListItem(lines[j]) && !isSubsectionTitle(lines[j])) {
          listItems.push(lines[j]);
          j += 1;
        }
        if (listItems.length >= 2) {
          section.blocks.push({ type: "h3", text: line.replace(/:$/, "") });
          section.blocks.push({ type: "ul", items: listItems });
          i = j;
          continue;
        }
        section.blocks.push({ type: "h3", text: line.replace(/:$/, "") });
        i += 1;
        continue;
      }

      if (looksLikeListItem(line)) {
        const listItems: string[] = [];
        let j = i;
        while (j < lines.length && looksLikeListItem(lines[j]) && !isSubsectionTitle(lines[j])) {
          listItems.push(lines[j]);
          j += 1;
        }
        if (listItems.length >= 2) {
          section.blocks.push({ type: "ul", items: listItems });
          i = j;
          continue;
        }
      }

      const para: string[] = [line];
      i += 1;
      while (
        i < lines.length &&
        !isSubsectionTitle(lines[i]) &&
        !(looksLikeListItem(lines[i]) && looksLikeListItem(lines[i + 1] ?? ""))
      ) {
        para.push(lines[i]);
        i += 1;
      }
      section.blocks.push({ type: "p", text: joinParagraph(para) });
    }

    sections.push(section);
    buffer = [];
  }

  for (; index < rawLines.length; index += 1) {
    const line = rawLines[index];
    if (isNumberedSection(line)) {
      flushBuffer();
      currentHeading = line;
    } else if (currentHeading) {
      buffer.push(line);
    }
  }
  flushBuffer();

  return { lastUpdated, sections };
}