import styles from "./Bars.module.css";

/** Biểu đồ thanh ngang một màu, có ghi số ở cuối thanh */
export function Bars({ title, items, percent = false }: { title: string; items: Array<[string, number]>; percent?: boolean }) {
  const max = Math.max(1, ...items.map(([, n]) => n));
  const total = items.reduce((sum, [, n]) => sum + n, 0);
  return (
    <div className={`card ${styles.box}`}>
      <b>{title}</b>
      <dl>
        {items.map(([name, n]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd><i style={{ width: `${(n / max) * 100}%` }} /> <span>{n}{percent && ` (${Math.round((n / total) * 100)}%)`}</span></dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
