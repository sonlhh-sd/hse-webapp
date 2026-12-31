"use client";

import { useEffect, useRef, useState } from "react";
import { vn } from "@/lib/number";
import { garbage, hazardous, type MonthState, type WasteRow } from "./waste";
import styles from "./WastePage.module.css";

interface WasteChartProps {
  title: string;
  months: Array<{ month: number; row?: WasteRow; state: MonthState }>;
}

const HEIGHT = 220;
const PAD = { left: 62, right: 8, top: 12, bottom: 26 };
const TICKS = 4;

/** Mốc trên của trục: số tròn gần nhất phía trên giá trị lớn nhất */
function niceMax(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  return (([1, 1.2, 1.6, 2, 2.4, 3.2, 4, 6, 8].find((s) => v / p <= s) ?? 10) * p);
}

/** Cột bo tròn đầu trên, chân vuông */
function bar(x: number, y: number, w: number, h: number, round: boolean): string {
  const r = round ? Math.min(4, h, w / 2) : 0;
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

const TIP_WIDTH = 200;

/** Đặt chú thích cạnh cột để không che cột: bên phải, hết chỗ thì bên trái */
function tipLeft(x: number, slot: number, width: number): number {
  const right = x + slot + 4;
  return right + TIP_WIDTH <= width ? right : Math.max(0, x - TIP_WIDTH - 4);
}

export function WasteChart({ title, months }: WasteChartProps) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const max = Math.max(0, ...months.map((m) => (m.row ? garbage(m.row.values) : 0)));
  const top = max ? niceMax(max) : 1;
  const plot = { w: width - PAD.left - PAD.right, h: HEIGHT - PAD.top - PAD.bottom };
  const base = PAD.top + plot.h;
  const slot = plot.w / months.length;
  const barWidth = Math.min(months.length > 3 ? 36 : 60, slot * 0.56);
  const hover = active === null ? undefined : months[active];

  return (
    <figure className={styles.chart}>
      <figcaption>
        <b>{title}</b>
        <span><i className={styles.hazard} /> Nguy hại (lỏng + rắn)</span>
        <span><i className={styles.normal} /> Không nguy hại</span>
      </figcaption>
      <div ref={box} className={styles.plot} onMouseLeave={() => setActive(null)}>
        {!max ? (
          <p className="muted">Chưa có số liệu trong kỳ này.</p>
        ) : width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={`${title}. Số liệu chi tiết ở bảng bên dưới.`}>
            {Array.from({ length: TICKS + 1 }, (_, i) => {
              const y = base - (plot.h * i) / TICKS;
              return (
                <g key={i}>
                  <line x1={PAD.left} x2={width - PAD.right} y1={y} y2={y} className={i ? styles.grid : styles.axis} />
                  <text x={PAD.left - 8} y={y + 4} textAnchor="end">{vn((top * i) / TICKS, 0)}</text>
                </g>
              );
            })}
            {months.map(({ month, row }, i) => {
              const center = PAD.left + slot * i + slot / 2;
              const x = center - barWidth / 2;
              const low = row ? (plot.h * hazardous(row.values)) / top : 0;
              const high = row ? (plot.h * row.values.rac_knh) / top : 0;
              const gap = low && high ? 2 : 0;
              return (
                <g key={month} onMouseEnter={() => setActive(i)} onClick={() => setActive(i)}>
                  <rect x={PAD.left + slot * i} y={PAD.top} width={slot} height={plot.h + PAD.bottom} className={active === i ? styles.active : styles.hit} />
                  {low > 0 && <path d={bar(x, base - low, barWidth, low, !high)} className={styles.hazard} />}
                  {high > gap && <path d={bar(x, base - low - high, barWidth, high - gap, true)} className={styles.normal} />}
                  <text x={center} y={HEIGHT - 8} textAnchor="middle">{slot < 28 ? month : `T${month}`}</text>
                </g>
              );
            })}
          </svg>
        )}
        {hover && max > 0 && (
          <div
            className={styles.tip}
            style={{ left: tipLeft(PAD.left + slot * active!, slot, width) }}
          >
            <b>Tháng {hover.month}</b>
            {hover.row ? (
              <>
                <span>Nguy hại: {vn(hazardous(hover.row.values))} kg</span>
                <span>Không nguy hại: {vn(hover.row.values.rac_knh)} kg</span>
                <span>Tổng: {vn(garbage(hover.row.values))} kg</span>
              </>
            ) : (
              <span>{hover.state === "future" ? "Chưa đến kỳ" : "Chưa nhập số liệu"}</span>
            )}
          </div>
        )}
      </div>
    </figure>
  );
}
