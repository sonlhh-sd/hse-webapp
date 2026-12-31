/** Tách riêng để thư viện Excel chỉ tải về khi người dùng bấm "Xuất Excel". */
import writeXlsxFile, { type Cell, type Row } from "write-excel-file/browser";
import { containers, FIELDS, monthsOf, periodLabel, type Amounts, type MonthState, type WasteRow } from "./waste";

type Months = Array<{ month: number; row?: WasteRow; state: MonthState }>;

const number = (value: number, bold = false): Cell => ({
  value, type: Number, format: "#,##0.###", ...(bold && { fontWeight: "bold" as const }),
});

export function buildSheet(year: number, quarter: number, months: Months, total: Amounts, today: Date): Row[] {
  const columns = FIELDS.length + 2;
  const wide = (value: string, bold = false): Row => [
    { value, type: String, columnSpan: columns, ...(bold && { fontWeight: "bold" as const, fontSize: 14 }) },
    ...Array<null>(columns - 1).fill(null),
  ];
  const line = (name: string, v: Amounts, bold = false): Row => [
    { value: name, type: String, ...(bold && { fontWeight: "bold" as const }) },
    ...FIELDS.map((f) => number(v[f.key], bold)),
    number(containers(v), bold),
  ];
  return [
    wide(`THỐNG KÊ XỬ LÝ CHẤT THẢI – ${periodLabel(year, quarter).toUpperCase()}`, true),
    wide(`Xí nghiệp Dịch vụ Cảng và Cung ứng vật tư thiết bị · Xuất ngày ${today.toLocaleDateString("vi-VN")}`),
    [],
    ["Tháng", ...FIELDS.map((f) => `${f.label} (${f.unit})`), "Tổng vỏ thùng (cái)"].map((value) => ({
      value, type: String, fontWeight: "bold" as const, wrap: true, align: "center" as const, backgroundColor: "#E3EEF9",
    })),
    ...months.map(({ month, row, state }): Row =>
      row ? line(`Tháng ${month}`, row.values) : [`Tháng ${month}`, state === "future" ? "Chưa đến kỳ" : "Chưa có số liệu"],
    ),
    line("Tổng", total, true),
  ];
}

export async function exportWaste(year: number, quarter: number, months: Months, total: Amounts): Promise<void> {
  const today = new Date();
  const stamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, "0")}${String(today.getDate()).padStart(2, "0")}`;
  await writeXlsxFile(buildSheet(year, quarter, months, total, today), {
    sheet: quarter ? `Quy ${quarter}-${year}` : `Nam ${year}`,
    columns: [{ width: 13 }, ...Array.from({ length: FIELDS.length + 1 }, () => ({ width: 15 }))],
    stickyRowsCount: 4,
    orientation: "landscape",
  }).toFile(`XuLyChatThai_${year}${quarter ? `_Q${quarter}` : ""}_${stamp}.xlsx`);
}
