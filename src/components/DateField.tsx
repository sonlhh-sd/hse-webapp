"use client";

import flatpickr from "flatpickr";
import { Vietnamese } from "flatpickr/dist/l10n/vn";
import "flatpickr/dist/flatpickr.min.css";
import { useEffect, useRef } from "react";

interface DateFieldProps {
  label: string;
  /** "yyyy-mm-dd" hoặc "" — chỉ đọc lúc mở ô */
  defaultValue: string;
  onChange: (iso: string) => void;
}

/** Ô ngày luôn hiện dd/mm/yyyy trên mọi máy, không phụ thuộc ngôn ngữ trình duyệt. */
export function DateField({ label, defaultValue, onChange }: DateFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const initial = useRef(defaultValue);
  const notify = useRef(onChange);

  useEffect(() => {
    notify.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const picker = flatpickr(input.current!, {
      dateFormat: "d/m/Y",
      allowInput: true,
      disableMobile: true,
      locale: Vietnamese,
      defaultDate: initial.current ? new Date(`${initial.current}T00:00:00`) : undefined,
      onChange: ([date], _text, self) => notify.current(date ? self.formatDate(date, "Y-m-d") : ""),
    });
    return () => picker.destroy();
  }, []);

  return (
    <div className="field">
      <label>
        {label}
        <input ref={input} className="inp" style={{ marginTop: 6, fontWeight: 400 }} placeholder="dd/mm/yyyy" autoComplete="off" />
      </label>
    </div>
  );
}
