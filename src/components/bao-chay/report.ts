/** Báo cáo Word song ngữ theo mẫu của Vietsovpetro. Chỉ nạp khi bấm tạo báo cáo. */
import {
  AlignmentType, BorderStyle, Document, ImageRun, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, VerticalAlign, WidthType,
} from "docx";
import { formatDate } from "@/lib/format";
import { faultText, type Device, type Fault } from "./fire";

interface ReportInput {
  month: number;
  year: number;
  devices: Device[];
  faults: Fault[];
  newDevices: string;
  noSystem: string;
  preparedBy: string;
  /** Phòng ký tắt */
  department: string;
  logo: ArrayBuffer;
}

const WIDTH = 9355;
const COLUMNS = [564, 1705, 1249, 1556, 1945, 2336];
const LOGO_WIDTH = 2010;
const TITLE_WIDTH = 7498;

const HEADER = [
  "QUY ĐỊNH",
  "PHỐI HỢP GIỮA CÁC ĐƠN VỊ VỀ VIỆC VẬN HÀNH, BẢO DƯỠNG, SỬA CHỮA HỆ THỐNG",
  "BÁO CHÁY TỰ ĐỘNG TRÊN CÁC CÔNG TRÌNH BỜ TRONG LIÊN DOANH VIỆT – NGA VIETSOVPETRO",
  "ПОЛОЖЕНИЕ О ВЗАИМОДЕЙСТВИИ ПОДРАЗДЕЛЕНИЙ СП ПРИ ВЫПОЛНЕНИИ РАБОТ ПО",
  "ЭКСПЛУАТАЦИИ, ТЕХНИЧЕСКОМУ ОБСЛУЖИВАНИЮ И РЕМОНТУ СИСТЕМ АВТОМАТИЧЕСКОЙ",
  'ПОЖАРНОЙ СИГНАЛИЗАЦИИ НА БЕРЕГОВЫХ ОБЪЕКТАХ СП "ВЬЕТСОВПЕТРО"',
];

const COLUMN_NAMES = [
  ["Stt", "П.п"],
  ["Tên hệ thống", "Наименование оборудования"],
  ["Vị trí lắp đặt", "Место установки"],
  ["Tình trạng hư hỏng/báo lỗi", "Состояние/повреждения"],
  ["Ngày phát hiện hư hỏng/báo lỗi", "Дата обнаружения/повреждения"],
  ["Biện pháp khắc phục", "Мероприятия для устранения"],
];

interface RunStyle {
  size?: number;
  bold?: boolean;
  italics?: boolean;
  underline?: object;
  color?: string;
  break?: number;
}

const run = (text: string, style: RunStyle = {}) => new TextRun({ text, font: "Times New Roman", size: 24, ...style });
const line = (children: TextRun[], after = 80, before = 0, center = false) =>
  new Paragraph({ children, spacing: { before, after }, alignment: center ? AlignmentType.CENTER : AlignmentType.LEFT });

const borders = (size: number) => {
  const b = { style: BorderStyle.SINGLE, size, color: "000000" };
  return { top: b, bottom: b, left: b, right: b };
};
const none = { style: BorderStyle.NONE };
const noBorders = { top: none, bottom: none, left: none, right: none };

interface CellStyle {
  center?: boolean;
  rowSpan?: number;
  run?: RunStyle;
}

function cell(column: number, text: string, { center = false, rowSpan, run: style }: CellStyle = {}): TableCell {
  return new TableCell({
    borders: borders(4), width: { size: COLUMNS[column], type: WidthType.DXA }, rowSpan,
    margins: { top: 60, bottom: 60, left: 80, right: 80 }, verticalAlign: VerticalAlign.CENTER,
    children: [line([run(text, { size: 20, ...style })], 0, 0, center)],
  });
}

function header(logo: ArrayBuffer): Table {
  return new Table({
    width: { size: LOGO_WIDTH + TITLE_WIDTH, type: WidthType.DXA },
    columnWidths: [LOGO_WIDTH, TITLE_WIDTH],
    rows: [new TableRow({
      children: [
        new TableCell({
          borders: borders(2), width: { size: LOGO_WIDTH, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
          margins: { top: 60, bottom: 60, left: 60, right: 60 },
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new ImageRun({
              type: "jpg", data: logo, transformation: { width: 110, height: 90 },
              altText: { title: "VSP Logo", description: "Vietsovpetro", name: "logo" },
            })],
          })],
        }),
        new TableCell({
          borders: borders(2), width: { size: TITLE_WIDTH, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
          margins: { top: 80, bottom: 80, left: 100, right: 100 },
          children: HEADER.map((text, i) => line([run(text, { bold: true, size: i ? 17 : 20 })], i ? 0 : 40, 0, true)),
        }),
      ],
    })],
  });
}

function faultTable(devices: Device[], faults: Fault[]): Table {
  const rows = devices.flatMap((d, i) => {
    const list = faults.filter((f) => f.deviceId === d.id);
    const rowSpan = list.length > 1 ? list.length : undefined;
    const system = [
      cell(0, String(i + 1), { center: true, rowSpan }), cell(1, d.name, { rowSpan, run: { bold: true } }), cell(2, d.location, { rowSpan }),
    ];
    if (!list.length) {
      return [new TableRow({ children: [...system, cell(3, "Không ghi nhận hư hỏng/báo lỗi", { run: { italics: true } }), cell(4, ""), cell(5, "")] })];
    }
    return list.map((f, k) => new TableRow({
      children: [...(k ? [] : system), cell(3, faultText(f)), cell(4, formatDate(f.date), { center: true }), cell(5, f.measure)],
    }));
  });
  return new Table({
    width: { size: WIDTH, type: WidthType.DXA },
    columnWidths: COLUMNS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: COLUMN_NAMES.map(([vi, ru], i) => new TableCell({
          borders: borders(4), width: { size: COLUMNS[i], type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 80, right: 80 },
          verticalAlign: VerticalAlign.CENTER, shading: { fill: "003087", type: ShadingType.CLEAR },
          children: [line([run(vi, { bold: true, color: "FFFFFF", size: 20 }), run(ru, { bold: true, color: "FFFFFF", size: 20, break: 1 })], 0, 0, true)],
        })),
      }),
      ...rows,
    ],
  });
}

/** Chỗ ký của Giám đốc, nằm nửa phải trang */
function signature(): Table {
  const left = Math.floor(WIDTH * 0.45);
  const box = (width: number, children: Paragraph[]) =>
    new TableCell({ borders: noBorders, width: { size: width, type: WidthType.DXA }, children });
  const blank = () => [0, 1, 2].map(() => line([run("")], 0));
  return new Table({
    width: { size: WIDTH, type: WidthType.DXA },
    columnWidths: [left, WIDTH - left],
    rows: [
      new TableRow({
        children: [
          box(left, [line([run("")], 0)]),
          box(WIDTH - left, [line([run("Giám đốc XNDV", { bold: true })], 40, 0, true), line([run("Директор ПОСОМ", { bold: true, size: 22 })], 0, 0, true)]),
        ],
      }),
      new TableRow({ children: [box(left, blank()), box(WIDTH - left, blank())] }),
    ],
  });
}

export async function downloadReport(r: ReportInput): Promise<void> {
  const bold = { bold: true };
  const blob = await Packer.toBlob(new Document({
    sections: [{
      properties: { page: { size: { width: 11907, height: 16840 }, margin: { top: 851, right: 992, bottom: 709, left: 1560 } } },
      children: [
        header(r.logo),
        line([], 160),
        line([run("BÁO CÁO TÌNH TRẠNG HOẠT ĐỘNG CỦA", { bold: true, size: 26 })], 20, 0, true),
        line([run("HỆ THỐNG BÁO CHÁY TỰ ĐỘNG", { bold: true, size: 26 })], 40, 0, true),
        line([run("Отчет о техническом состоянии системы АПС", { bold: true, size: 22 })], 60, 0, true),
        line([run(`Tháng/Месяц      ${r.month}/${r.year}`)], 40, 0, true),
        line([run("Đơn vị/Предприятие: XN Dịch vụ / ПОСОМ")], 200, 0, true),
        line([run("1.  Các thiết bị hư hỏng/báo lỗi/", bold)], 0),
        line([run("    Выявленные отказы, повреждения оборудований:", bold)], 100),
        faultTable(r.devices, r.faults),
        line([run("2.  Các thiết bị mới lắp đặt/cải tạo lại chưa đưa vào hoạt động: ", bold)], 0, 240),
        line([run("    Установка нового оборудования/ модернизация без ввода в эксплуатацию:", { size: 22 })], 80),
        line([run(r.newDevices)], 200),
        line([run("3.  Các công trình chưa được lắp đặt hệ thống báo cháy tự động:", bold)], 0),
        line([run("    Объекты, на которых не установлена система АПС:", { size: 22 })], 80),
        line([run(r.noSystem)], 600),
        signature(),
        line([], 240),
        line([run("Ký tắt", { bold: true, underline: {} })], 0),
        line([run(r.department, { bold: true, underline: {} })], 240),
        line([run("Thực hiện/ Выпол.: ", { bold: true, italics: true }), run(r.preparedBy, { bold: true, italics: true })], 0),
      ],
    }],
  }));
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `BaoCao_BCTD_T${r.month}_${r.year}.docx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
