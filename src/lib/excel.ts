/** Chỉ nạp bằng import() khi người dùng bấm xuất, để trang mở không phải tải thư viện Excel. */
import writeXlsxFile, { type Cell, type Row } from "write-excel-file/browser";

export type { Cell, Row };

const ORG = "Xí nghiệp Dịch vụ Cảng và Cung ứng vật tư thiết bị";

export const num = (value: number, bold = false): Cell => ({
  value, type: Number, format: "#,##0.###", ...(bold && { fontWeight: "bold" as const }),
});
export const text = (value: string, bold = false): Cell => ({
  value, type: String, wrap: true, alignVertical: "top", ...(bold && { fontWeight: "bold" as const }),
});

export const headerRow = (names: string[]): Row =>
  names.map((value) => ({
    value, type: String, fontWeight: "bold" as const, wrap: true, align: "center" as const,
    alignVertical: "center" as const, backgroundColor: "#E3EEF9",
  }));

function wide(value: string, columns: number, title: boolean): Row {
  return [
    { value, type: String, columnSpan: columns, ...(title && { fontWeight: "bold" as const, fontSize: 14 }) },
    ...Array<null>(columns - 1).fill(null),
  ];
}

export interface Sheet {
  name: string;
  title: string;
  header: string[];
  rows: Row[];
  /** Bề rộng cột, tính bằng số ký tự */
  widths: number[];
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Mỗi trang tính: tiêu đề, dòng đơn vị và ngày xuất, hàng tiêu đề cột rồi tới số liệu. */
export async function downloadExcel(fileName: string, sheets: Sheet[]): Promise<void> {
  const now = new Date();
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  await writeXlsxFile(
    sheets.map((s) => ({
      data: [
        wide(s.title, s.header.length, true),
        wide(`${ORG} · Xuất ngày ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`, s.header.length, false),
        [],
        headerRow(s.header),
        ...s.rows,
      ],
      sheet: s.name.replace(/[\\/?*[\]:]/g, "-").slice(0, 31),
      columns: s.widths.map((width) => ({ width })),
      stickyRowsCount: 4,
      orientation: "landscape" as const,
    })),
  ).toFile(`${fileName}_${stamp}.xlsx`);
}
