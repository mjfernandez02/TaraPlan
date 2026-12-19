import type { Plan } from "./planTypes";

type PdfLine = { text: string; kind: "title" | "section" | "body" | "small" };
type PdfPage = { lines: PdfLine[] };

const pageWidth = 595;
const pageHeight = 842;

function cleanText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[₱]/g, "PHP ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapText(text: string, maxLength: number): string[] {
  const words = cleanText(text).split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxLength && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function eventDate(date?: string): string {
  if (!date) return "Date not set";
  return new Intl.DateTimeFormat("en-PH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function money(amount: number): string {
  return `PHP ${new Intl.NumberFormat("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

function createLines(plan: Plan): PdfLine[] {
  const lines: PdfLine[] = [
    { text: plan.title, kind: "title" },
    { text: "", kind: "small" },
    { text: "", kind: "body" },
    { text: "EVENT", kind: "section" },
    { text: `Date: ${eventDate(plan.finalDate)}`, kind: "body" },
    { text: `Time: ${plan.eventTime || "Not set"}`, kind: "body" },
    { text: `Location: ${plan.eventLocation || "Not set"}`, kind: "body" },
    {
      text: `Group: ${plan.joinedCount} ${plan.joinedCount === 1 ? "person" : "people"}`,
      kind: "body",
    },
  ];

  if (plan.note) lines.push({ text: `Plan note: ${plan.note}`, kind: "body" });

  if (plan.selectedOption) {
    lines.push({ text: "", kind: "body" });
    lines.push({ text: "CHOSEN PLAN", kind: "section" });
    lines.push({ text: plan.selectedOption.title, kind: "body" });
    if (plan.selectedOption.description)
      lines.push({ text: plan.selectedOption.description, kind: "body" });
    if (plan.selectedOption.location)
      lines.push({
        text: `Location: ${plan.selectedOption.location}`,
        kind: "body",
      });
    if (plan.selectedOption.estimatedCostPerPerson !== undefined)
      lines.push({
        text: `Estimated per person: ${money(plan.selectedOption.estimatedCostPerPerson)}`,
        kind: "body",
      });
  }

  lines.push({ text: "", kind: "body" });
  lines.push({ text: `CHECKLIST (${plan.needs.length})`, kind: "section" });
  if (plan.needs.length) {
    for (const item of plan.needs) {
      lines.push({
        text: `${item.title} - ${item.status.toUpperCase()}`,
        kind: "body",
      });
      if (item.details)
        lines.push({ text: `Details: ${item.details}`, kind: "small" });
      lines.push({
        text: `Responsible: ${item.responsibleName || "Not assigned"}`,
        kind: "small",
      });
    }
  } else {
    lines.push({ text: "No checklist items yet.", kind: "body" });
  }

  const total = plan.costs.reduce((sum, item) => sum + item.amount, 0);
  lines.push({ text: "", kind: "body" });
  lines.push({ text: `SHARED COSTS (${plan.costs.length})`, kind: "section" });
  if (plan.costs.length) {
    for (const item of plan.costs) {
      const responsible = item.responsibleName
        ? ` · Responsible: ${item.responsibleName}`
        : " · Unassigned";
      const status = item.status === "paid" ? "Paid" : "Planned";
      lines.push({
        text: `${item.title} - ${money(item.amount)} · ${status}${responsible}`,
        kind: "body",
      });
    }
    lines.push({ text: `Total planned costs: ${money(total)}`, kind: "body" });
  } else {
    lines.push({ text: "No shared costs added.", kind: "body" });
  }

  const paidPayments = (plan.payments ?? []).filter(
    (item) => item.status === "marked_paid",
  ).length;
  lines.push({ text: "", kind: "body" });
  lines.push({
    text: `REIMBURSEMENTS (${paidPayments}/${(plan.payments ?? []).length} REPORTED PAID)`,
    kind: "section",
  });
  if (plan.payments?.length) {
    for (const item of plan.payments) {
      const status = item.verifiedAt
        ? "VERIFIED BY PLANNER"
        : item.status === "marked_paid"
          ? "REPORTED PAID · AWAITING PLANNER CHECK"
          : "NOT PAID";
      lines.push({
        text: `${item.payerName} pays ${item.recipientName} - ${money(item.amount)} - ${status}`,
        kind: "body",
      });
    }
  } else {
    lines.push({ text: "No reimbursement payments recorded yet.", kind: "body" });
  }
  if (plan.contributions.length) {
    lines.push({
      text: "Earlier contribution entries are preserved, but excluded from balances because they did not record a payment recipient.",
      kind: "small",
    });
  }

  lines.push({ text: `Paid expenses to split equally: ${money(plan.settlement.paidCostTotal)}`, kind: "body" });
  for (const transfer of plan.settlement.suggestedTransfers) {
    const payer = plan.members.find((member) => member.id === transfer.payerId)?.displayName ?? "Member";
    const recipient = plan.members.find((member) => member.id === transfer.recipientId)?.displayName ?? "Member";
    lines.push({ text: `Suggested: ${payer} pays ${recipient} ${money(transfer.amount)}`, kind: "body" });
  }

  lines.push({ text: "", kind: "body" });
  lines.push({
    text: "Proof photos are not included. Reported payments affect balances only after the planner checks the proof. TaraPlan does not transfer money.",
    kind: "small",
  });
  return lines;
}

function makePages(lines: PdfLine[]): PdfPage[] {
  const pages: PdfPage[] = [{ lines: [] }];
  let y = 750;

  for (const line of lines) {
    const leading =
      line.kind === "title"
        ? 27
        : line.kind === "section"
          ? 22
          : line.kind === "small"
            ? 13
            : 16;
    for (const wrapped of wrapText(
      line.text,
      line.kind === "title" ? 48 : 82,
    )) {
      if (y < 64) {
        pages.push({ lines: [] });
        y = pageHeight - 62;
      }
      pages[pages.length - 1].lines.push({ ...line, text: wrapped });
      y -= leading;
    }
    if (line.kind === "section") y -= 3;
  }
  return pages;
}

function escapePdfText(text: string): string {
  return cleanText(text).replace(/([\\()])/g, "\\$1");
}

function pageContent(
  page: PdfPage,
  pageNumber: number,
  pageCount: number,
): string {
  const commands = ["q", "0.125 0.231 0.212 rg", "0 774 595 68 re", "f", "Q"];
  let y = 755;

  if (pageNumber === 1) {
    commands.push("0.88 0.95 0.57 rg BT /F1 11 Tf 48 814 Td (TaraPlano) Tj ET");
    commands.push(
      "0.91 0.95 0.90 rg BT /F1 8 Tf 48 797 Td (FINAL EVENT DETAILS) Tj ET",
    );
  } else {
    commands.push(
      "0.88 0.95 0.57 rg BT /F1 10 Tf 48 813 Td (TaraPlano - Event details) Tj ET",
    );
  }

  for (const line of page.lines) {
    const isTitle = line.kind === "title";
    const isSection = line.kind === "section";
    const isSmall = line.kind === "small";
    const size = isTitle ? 19 : isSection ? 11 : isSmall ? 8 : 9;
    const leading = isTitle ? 24 : isSection ? 18 : isSmall ? 12 : 15;

    if (isSection) {
      commands.push(`0.196 0.408 0.365 rg 48 ${y + 3} 4 12 re f`);
    }
    const color = isSmall ? "0.42 0.48 0.45" : "0.13 0.22 0.20";
    commands.push(
      `${color} rg BT /F1 ${size} Tf ${isSection ? 60 : 48} ${y} Td (${escapePdfText(line.text)}) Tj ET`,
    );
    y -= leading;
    if (isSection) y -= 2;
  }

  commands.push(`0.85 0.88 0.84 RG 48 42 m 547 42 l S`);
  commands.push(`BT /F1 8 Tf 48 28 Td (TaraPlano - event plan) Tj ET`);
  commands.push(`BT /F1 8 Tf 515 28 Td (${pageNumber} / ${pageCount}) Tj ET`);
  return commands.join("\n");
}

function makePdf(pages: PdfPage[]): ArrayBuffer {
  const objects: string[] = [];
  const pageIds = pages.map((_, index) => 4 + index * 2);
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
  );
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

  pages.forEach((page, index) => {
    const pageId = pageIds[index];
    const streamId = pageId + 1;
    const content = pageContent(page, index + 1, pages.length);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`,
    );
    objects.push(
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  });

  let document = "%PDF-1.4\n% TaraPlano event details\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(new TextEncoder().encode(document).length);
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = new TextEncoder().encode(document).length;
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1))
    document += `${String(offset).padStart(10, "0")} 00000 n \n`;
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  const bytes = new TextEncoder().encode(document);
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

export function downloadEventPdf(plan: Plan): void {
  const blob = new Blob([makePdf(makePages(createLines(plan)))], {
    type: "application/pdf",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const safeTitle = cleanText(plan.title)
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  link.href = url;
  link.download = `TaraPlano-${safeTitle || "event"}.pdf`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
