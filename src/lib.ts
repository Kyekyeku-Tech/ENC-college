import type {
  Student,
  Payment,
  OtherPayment,
  Settings,
  Programme,
  User,
} from "./types";
import { request } from "./store";
export const receiptBrandName = "ENC COLLEGE";
export const receiptNonRefundableNotice = "FEES PAID ARE NOT REFUNDABLE";
export const money = (value: number) =>
  new Intl.NumberFormat("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
export const ghs = (value: number) => `GH₵ ${money(value)}`;
export const compactMoney = (value: number) =>
  value >= 1000 ? `GH₵ ${(value / 1000).toFixed(1)}k` : ghs(value);
export const fullName = (s: Student) =>
  [s.firstName, s.middleName, s.lastName].filter(Boolean).join(" ");
export const isSystemAdministrator = (
  user: Pick<User, "name" | "email" | "staffId">,
) =>
  user.staffId?.trim().toUpperCase() === "ENC-STAFF-001" ||
  user.email?.trim().toLowerCase() === "kyekyekutech@gmail.com" ||
  user.name?.trim().toLowerCase() === "safo oppong";
export const displayStaffName = (name?: string) =>
  name?.trim().toLowerCase() === "safo oppong" ? "System Admin" : name || "";
export const studentNumber = (s: Pick<Student, "id" | "indexNumber">) =>
  s.indexNumber || s.id;
export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
export const today = () => new Date().toISOString().slice(0, 10);
export const niceDate = (date: string) =>
  date
    ? new Date(
        date.length === 10 ? date + "T12:00:00" : date,
      ).toLocaleDateString("en-GH", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Not specified";
export const relativeDate = (date: string) => {
  const days = Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
  return days === 0
    ? "Today"
    : days === 1
      ? "Yesterday"
      : days < 7
        ? `${days} days ago`
        : niceDate(date);
};
export async function api<T = any>(
  path: string,
  body?: unknown,
  method?: string,
): Promise<T> {
  return (await request(path, body, method)) as T;
}
export function navigate(path: string) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0, behavior: "instant" });
}
export const whatsappUrl = (phone: string, message: string) =>
  `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function exportCsv(
  name: string,
  headers: string[],
  rows: (string | number | boolean)[][],
) {
  const escape = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  download(
    new Blob(
      [
        "\ufeff" +
          [headers, ...rows].map((r) => r.map(escape).join(",")).join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    ),
    name + ".csv",
  );
}
let receiptLogoPromise: Promise<string> | undefined;
function receiptLogo() {
  if (!receiptLogoPromise) {
    receiptLogoPromise = new Promise<string>((resolve, reject) => {
      const img = new Image();
      const timeout = setTimeout(
        () =>
          reject(
            new Error(
              "The academy logo could not be loaded. Refresh the page and try again.",
            ),
          ),
        8000,
      );
      img.onload = () => {
        clearTimeout(timeout);
        try {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 256;
          const context = canvas.getContext("2d");
          if (!context)
            throw new Error("Your browser could not prepare the receipt logo.");
          context.drawImage(img, 0, 0, 256, 256);
          resolve(canvas.toDataURL("image/png"));
        } catch (error) {
          reject(error);
        }
      };
      img.onerror = () => {
        clearTimeout(timeout);
        reject(
          new Error(
            "The academy logo could not be loaded. Refresh the page and try again.",
          ),
        );
      };
      // This is the same academy mark used by the installed website icon.
      img.src = "/favicon.svg";
    }).catch((error) => {
      receiptLogoPromise = undefined;
      throw error;
    });
  }
  return receiptLogoPromise;
}

export async function createReceiptPdf(
  p: Payment | OtherPayment,
  settings: Settings,
  programmes: Programme[],
) {
  const { jsPDF } = await import("jspdf");
  const logo = await receiptLogo();
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });
  const width = pdf.internal.pageSize.getWidth(),
    height = pdf.internal.pageSize.getHeight();
  const margin = 10,
    right = width - margin,
    contentWidth = width - margin * 2,
    contentBottom = height - 20,
    navy = [16, 42, 67] as const,
    indigo = [37, 73, 153] as const,
    muted = [100, 116, 139] as const;
  const isOtherPayment = "payerName" in p;
  const isReversed = "voided" in p && p.voided;
  const programme = isOtherPayment
    ? ""
    : programmes.find((x) => x.id === p.studentSnapshot.programme)?.name ||
      p.studentSnapshot.programme;
  let y = 0;
  const font = (size: number, bold = false) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
  };
  const header = (continued = false) => {
    pdf.setFillColor(...navy);
    pdf.rect(0, 0, width, continued ? 25 : 32, "F");
    pdf.setFillColor(245, 185, 66);
    pdf.rect(0, continued ? 25 : 32, width, 1, "F");
    pdf.addImage(
      logo,
      "PNG",
      margin,
      7,
      continued ? 12 : 16,
      continued ? 12 : 16,
    );
    const textX = margin + (continued ? 16 : 21);
    font(continued ? 11 : 15, true);
    const available = right - textX;
    let schoolName = receiptBrandName;
    while (pdf.getTextWidth(schoolName) > available && pdf.getFontSize() > 9)
      pdf.setFontSize(pdf.getFontSize() - 0.5);
    let schoolLines = pdf.splitTextToSize(schoolName, available) as string[];
    while (schoolLines.length > 2 && pdf.getFontSize() > 6) {
      pdf.setFontSize(pdf.getFontSize() - 0.5);
      schoolLines = pdf.splitTextToSize(schoolName, available) as string[];
    }
    pdf.setTextColor(255, 255, 255);
    pdf.text(
      schoolLines,
      textX,
      continued ? 11 : schoolLines.length > 1 ? 11 : 15,
      { lineHeightFactor: 1.05 },
    );
    font(7.5);
    pdf.setTextColor(245, 185, 66);
    pdf.text(
      continued
        ? "OFFICIAL RECEIPT / CONTINUED"
        : isOtherPayment
          ? "OFFICIAL OTHER PAYMENT RECEIPT"
          : "OFFICIAL PAYMENT RECEIPT",
      textX,
      continued ? 20 : 26,
    );
    y = continued ? 32 : 38;
    pdf.setTextColor(...navy);
  };
  const newPage = () => {
    pdf.addPage("a5", "portrait");
    header(true);
  };
  const ensureSpace = (space: number) => {
    if (y + space > contentBottom) newPage();
  };
  const textBlock = (
    value: string,
    size: number,
    bold = false,
    lineHeight = 3.8,
  ) => {
    font(size, bold);
    const lines = pdf.splitTextToSize(value, contentWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight);
      pdf.text(line, margin, y);
      y += lineHeight;
    }
  };
  const field = (label: string, value: string) => {
    const valueX = margin + 34,
      valueWidth = right - valueX;
    font(8.2);
    const lines = pdf.splitTextToSize(
      value || "Not supplied",
      valueWidth,
    ) as string[];
    let offset = 0;
    while (offset < lines.length) {
      ensureSpace(6);
      const count = Math.max(1, Math.floor((contentBottom - y - 2) / 3.6));
      const chunk = lines.slice(offset, offset + count);
      font(7.5);
      pdf.setTextColor(...muted);
      pdf.text(label, margin, y);
      font(8.2);
      pdf.setTextColor(...navy);
      pdf.text(chunk, valueX, y, { lineHeightFactor: 1.24 });
      y += chunk.length * 3.6 + 2.2;
      offset += chunk.length;
      if (offset < lines.length) newPage();
    }
  };
  header();
  const contacts = [
    settings.address,
    [settings.phone, settings.email].filter(Boolean).join("  |  "),
  ].filter(Boolean);
  for (const contact of contacts) {
    pdf.setTextColor(...muted);
    textBlock(contact, 7.5, false, 3.5);
  }
  if (contacts.length) y += 2;
  // Receipt details use the original transaction snapshot.
  field("Receipt number", p.receiptNumber);
  field("Payment date", niceDate(p.date));
  ensureSpace(25);
  if (isReversed) {
    pdf.setFillColor(254, 242, 242);
    pdf.setTextColor(...muted);
  } else {
    pdf.setFillColor(...indigo);
    pdf.setTextColor(222, 232, 255);
  }
  pdf.roundedRect(margin, y - 1, contentWidth, 21, 3, 3, "F");
  if (!isReversed) {
    pdf.setFillColor(245, 185, 66);
    pdf.roundedRect(margin, y - 1, 2, 21, 1, 1, "F");
  }
  font(7.5, true);
  if (isReversed) pdf.setTextColor(185, 28, 28);
  pdf.text(
    isReversed ? "PAYMENT REVERSED" : "AMOUNT RECEIVED",
    margin + 5,
    y + 5,
  );
  font(19, true);
  if (isReversed) pdf.setTextColor(185, 28, 28);
  else pdf.setTextColor(255, 255, 255);
  const amount = `GHS ${money(p.amount)}`;
  while (pdf.getTextWidth(amount) > contentWidth - 10)
    pdf.setFontSize(pdf.getFontSize() - 0.5);
  pdf.text(amount, margin + 5, y + 14.5);
  y += 24;
  ensureSpace(12);
  font(7.2, true);
  pdf.setTextColor(...muted);
  pdf.text("ISSUED TO", margin, y);
  y += 5;
  pdf.setTextColor(...navy);
  textBlock(
    isOtherPayment ? p.payerName : p.studentSnapshot.name,
    11,
    true,
    4.5,
  );
  y += 2;
  const details: [string, string][] = isOtherPayment
    ? [
        ["Purpose", p.purpose],
        ["Payer phone", p.payerPhone || "Not supplied"],
        ["Payer email", p.payerEmail || "Not supplied"],
        ["Payment method", p.method],
        ["Reference", p.reference || "Not supplied"],
        ["Received by", p.receivedBy],
      ]
    : [
        ["Index number", p.studentSnapshot.indexNumber || p.studentId],
        ["Programme", `${programme} / ${p.studentSnapshot.year}`],
        ["Payment method", p.method],
        ["Reference", p.reference || "Not supplied"],
        ["Received by", p.receivedBy],
        ["Description", p.notes || "Programme fee payment"],
      ];
  for (const [label, value] of details) field(label, value);
  y += 3;
  if (!isOtherPayment) {
    ensureSpace(36);
    pdf.setFillColor(247, 249, 252);
    pdf.roundedRect(margin, y - 2, contentWidth, 32, 2.5, 2.5, "F");
    const financialRows: [string, number][] = [
      ["Total agreed fees", p.totalFees],
      ["Discount", p.discount || 0],
      ["Previous payments", p.previousPaid],
      ["Balance at this payment", p.balanceAfter],
    ];
    financialRows.forEach(([label, value], index) => {
      const balance = index === financialRows.length - 1;
      if (balance) {
        pdf.setDrawColor(220, 228, 238);
        pdf.line(margin + 5, y - 1, right - 5, y - 1);
        y += 2;
      }
      font(balance ? 9 : 8.2, balance);
      pdf.setTextColor(...navy);
      pdf.text(label, margin + 5, y + 3);
      const formatted = `GHS ${money(value)}`;
      while (pdf.getTextWidth(formatted) > 45)
        pdf.setFontSize(pdf.getFontSize() - 0.5);
      pdf.text(formatted, right - 5, y + 3, { align: "right" });
      y += 6.5;
    });
    y += 6;
  }
  if ("voided" in p && p.voided) {
    ensureSpace(9);
    pdf.setTextColor(185, 28, 28);
    textBlock("REVERSED / " + (p.voidReason || "Payment reversed"), 8, true);
    y += 5;
  }
  ensureSpace(18);
  pdf.setDrawColor(177, 190, 204);
  pdf.line(margin, y + 5, margin + 58, y + 5);
  font(7.2);
  pdf.setTextColor(...muted);
  pdf.text("Authorised signature / academy stamp", margin, y + 10);
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFillColor(255, 248, 231);
    pdf.roundedRect(margin - 1, height - 27, contentWidth + 2, 9, 2, 2, "F");
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, height - 16, right, height - 16);
    font(7.2, true);
    pdf.setTextColor(154, 97, 27);
    pdf.text(receiptNonRefundableNotice, width / 2, height - 21, {
      align: "center",
    });
    font(7.3, true);
    pdf.setTextColor(...navy);
    pdf.text(
      "Thank you. Keep this receipt for your records.",
      margin,
      height - 11,
    );
    font(6.8);
    pdf.setTextColor(...muted);
    pdf.text(
      "payerName" in p
        ? "This receipt records a standalone payment, not a student fee balance."
        : "Balance shown is the balance when this payment was recorded.",
      margin,
      height - 6,
    );
    pdf.text(`${page} / ${pages}`, right, height - 11, { align: "right" });
  }
  return pdf;
}

export async function receiptPdf(
  p: Payment | OtherPayment,
  settings: Settings,
  programmes: Programme[],
  print = false,
) {
  const pdf = await createReceiptPdf(p, settings, programmes);
  if (print) {
    const url = pdf.output("bloburl");
    const tab = window.open(url, "_blank");
    if (!tab) throw new Error("Allow pop-ups to open the printable PDF.");
  } else pdf.save(p.receiptNumber + ".pdf");
}
export async function reportPdf(
  title: string,
  headers: string[],
  rows: (string | number)[][],
  settings: Settings,
) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape" });
  const width = 260 / headers.length;
  let y = 40;
  const header = () => {
    pdf.setFontSize(19);
    pdf.setTextColor(16, 42, 67);
    pdf.text(settings.name + " · " + title, 16, 20);
    pdf.setFontSize(9);
    pdf.text("Generated " + niceDate(today()), 16, 28);
    pdf.setFillColor(237, 242, 249);
    pdf.rect(15, 34, 267, 11, "F");
    pdf.setFont("helvetica", "bold");
    headers.forEach((h, i) => pdf.text(h, 18 + i * width, 41));
    pdf.setFont("helvetica", "normal");
    y = 53;
  };
  header();
  rows.forEach((row) => {
    if (y > 190) {
      pdf.addPage();
      header();
    }
    let max = 1;
    row.forEach((v, i) => {
      const lines = pdf.splitTextToSize(String(v), width - 5);
      max = Math.max(max, lines.length);
      pdf.text(lines, 18 + i * width, y);
    });
    y += Math.max(10, max * 5 + 4);
    pdf.setDrawColor(232, 237, 243);
    pdf.line(16, y - 4, 282, y - 4);
  });
  pdf.save(title.toLowerCase().replaceAll(" ", "-") + ".pdf");
}
