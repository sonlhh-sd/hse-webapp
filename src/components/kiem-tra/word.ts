/** Biên bản kiểm tra dạng Word, A4 ngang. Chỉ nạp khi bấm xuất. */
import {
  AlignmentType, BorderStyle, Document, Packer, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import { formatDate, formatDateTime } from "@/lib/format";
import type { UnitNames } from "@/lib/units";
import { FIX_TEXT, isMonthly, LEVEL_TEXT, monthKey, placeText, ROLES, timeText, type Inspection } from "./inspection";

const LONG = 16838; // 297 mm
const SHORT = 11906; // 210 mm
const MARGIN = 851; // 15 mm
const WIDTH = LONG - MARGIN * 2;
const BLUE = "003087";

const line = { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" };
const run = (text: string, options: object = {}) => new TextRun({ text, font: "Times New Roman", ...options });

function cell(width: number, children: TextRun[], header = false, center = false): TableCell {
  return new TableCell({
    children: [new Paragraph({ children, ...(center && { alignment: AlignmentType.CENTER }) })],
    width: { size: width, type: WidthType.DXA },
    borders: { top: line, bottom: line, left: line, right: line },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    ...(header && { shading: { fill: BLUE, type: ShadingType.CLEAR } }),
  });
}

/** Cột cuối nhận phần bề rộng còn lại */
function grid(widths: number[], header: string[], rows: string[][], centered: number[]): Table {
  const all = [...widths, WIDTH - widths.reduce((a, b) => a + b, 0)];
  return new Table({
    width: { size: WIDTH, type: WidthType.DXA },
    columnWidths: all,
    rows: [
      new TableRow({ tableHeader: true, children: header.map((h, i) => cell(all[i], [run(h, { bold: true, color: "FFFFFF", size: 20 })], true)) }),
      ...rows.map((r) => new TableRow({ children: r.map((t, i) => cell(all[i], [run(t)], false, centered.includes(i))) })),
    ],
  });
}

function facts(items: Array<[string, string]>): Table {
  const width = Math.floor(WIDTH / items.length);
  return new Table({
    width: { size: WIDTH, type: WidthType.DXA },
    columnWidths: items.map(() => width),
    rows: [new TableRow({ children: items.map(([k, v]) => cell(width, [run(`${k}: `, { bold: true }), run(v)])) })],
  });
}

const title = (text: string, size: number, color?: string) =>
  new Paragraph({ children: [run(text, { bold: true, size, color })], alignment: AlignmentType.CENTER, spacing: { after: 80 } });
const section = (text: string) =>
  new Paragraph({
    children: [run(text, { bold: true, size: 22, color: BLUE })],
    spacing: { before: 180, after: 80 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: BLUE, space: 1 } },
  });

export async function downloadWord(row: Inspection, names: UnitNames, author: string): Promise<void> {
  const monthly = isMonthly(row.level);
  const name = `Kiểm tra ${LEVEL_TEXT[row.level].toLowerCase()}${row.level === "khac" && row.otherName ? ` - ${row.otherName}` : ""}`;
  const state = (s: keyof typeof FIX_TEXT) => (s ? FIX_TEXT[s] : "");
  const content = [
    title("LIÊN DOANH VIỆT - NGA VIETSOVPETRO", 20),
    title("Xí nghiệp Dịch vụ Cảng và Cung ứng vật tư thiết bị", 22),
    title("KIỂM TRA AN TOÀN", 28, BLUE),
    title(name.toUpperCase(), 24),
    facts(monthly
      ? [["Tháng kiểm tra", timeText(row)], ["Đơn vị", placeText(row, names)], ["Số lần kiểm tra", String(row.times)], ["Số vi phạm", String(row.violations.length)]]
      : [["Ngày kiểm tra", timeText(row)], ["Nơi kiểm tra", row.place]]),
    ...(row.team.length
      ? [
          section("THÀNH PHẦN ĐOÀN KIỂM TRA"),
          grid([600, 4900, 4900], ["STT", "Họ và tên", "Chức danh", "Vai trò"], row.team.map((m, i) => [String(i + 1), m.name, m.title, ROLES[m.role] ?? ""]), [0]),
        ]
      : []),
    ...(row.violations.length
      ? [
          section("NỘI DUNG VI PHẠM / GHI NHẬN"),
          monthly
            ? grid([600, 3800, 1600, 2800, 1800], ["STT", "Nội dung vi phạm", "Vị trí", "Biện pháp khắc phục", "Tình trạng", "Phân loại vi phạm"],
                row.violations.map((v, i) => [String(i + 1), v.content, v.place, v.remedy, state(v.state), v.types.join(", ")]), [0, 4])
            : grid([600, 2800, 1200, 1500, 1800, 1300, 1300, 1900],
                ["STT", "Nội dung", "Vị trí", "Cơ sở viện dẫn", "Biện pháp khắc phục", "Thời hạn", "Tình trạng", "Phân loại", "Báo cáo kết quả"],
                row.violations.map((v, i) => [
                  String(i + 1), v.content, v.place, v.basis, v.remedy, v.regular ? "Thường xuyên" : v.deadline ? formatDate(v.deadline) : "",
                  state(v.state), v.types.join(", "), v.report,
                ]), [0, 5, 6]),
        ]
      : [section("NỘI DUNG VI PHẠM / GHI NHẬN"), new Paragraph({ children: [run("Không có vi phạm / ghi nhận.")] })]),
    new Paragraph({
      children: [run(`Nhập bởi: ${author}${row.createdAt ? ` · ${formatDateTime(row.createdAt)}` : ""}`, { size: 18, color: "888888" })],
      alignment: AlignmentType.RIGHT, spacing: { before: 200 },
    }),
  ];
  const blob = await Packer.toBlob(new Document({
    sections: [{
      properties: {
        page: {
          size: { width: SHORT, height: LONG, orientation: PageOrientation.LANDSCAPE },
          margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
        },
      },
      children: content,
    }],
  }));
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Bien-ban-${name.replace(/[\s/\\:*?"<>|]+/g, "-")}-${row.month !== null ? monthKey(row.month) : row.date}.docx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
