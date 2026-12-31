"use client";

import flatpickr from "flatpickr";
import { Vietnamese } from "flatpickr/dist/l10n/vn";
import "flatpickr/dist/flatpickr.min.css";
import { useEffect, useRef } from "react";

interface DateFieldProps {
  label: string;
  /** "yyyy-mm-dd" (có `time` thì "yyyy-mm-dd hh:mm") hoặc "" — chỉ đọc lúc mở ô */
  defaultValue: string;
  /** Nhập cả giờ phút */
  time?: boolean;
  onChange: (iso: string) => void;
}

/** Ô ngày luôn hiện dd/mm/yyyy trên mọi máy, không phụ thuộc ngôn ngữ trình duyệt. */
export function DateField({ label, defaultValue, time = false, onChange }: DateFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const initial = useRef(defaultValue);
  const notify = useRef(onChange);

  useEffect(() => {
    notify.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const picker = flatpickr(input.current!, {
      enableTime: time,
      time_24hr: true,
      dateFormat: time ? "H:i, d/m/Y" : "d/m/Y",
      allowInput: true,
      disableMobile: true,
      locale: Vietnamese,
      defaultDate: initial.current ? new Date(time ? initial.current.replace(" ", "T") : `${initial.current}T00:00:00`) : undefined,
      onChange: ([date], _text, self) => notify.current(date ? self.formatDate(date, time ? "Y-m-d H:i" : "Y-m-d") : ""),
    });
    return () => picker.destroy();
  }, [time]);

  return (
    <div className="field">
      <label>
        {label}
        <input ref={input} className="inp" style={{ marginTop: 6, fontWeight: 400 }} placeholder={time ? "giờ:phút, dd/mm/yyyy" : "dd/mm/yyyy"} autoComplete="off" />
      </label>
    </div>
  );
}
