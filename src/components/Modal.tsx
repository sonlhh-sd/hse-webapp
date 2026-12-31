"use client";

import { useEffect, type FormEvent, type ReactNode } from "react";

interface ModalProps {
  title: ReactNode;
  width?: number;
  /** Biểu mẫu dài: chỉ đóng bằng nút, tránh lỡ bấm ra ngoài hoặc Esc mà mất nội dung */
  keepOpen?: boolean;
  onClose: () => void;
  onSubmit: () => void;
  footer: ReactNode;
  children: ReactNode;
}

export function Modal({ title, width = 440, keepOpen = false, onClose, onSubmit, footer, children }: ModalProps) {
  useEffect(() => {
    if (keepOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keepOpen, onClose]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <div className="modal-bg open" onMouseDown={(e) => !keepOpen && e.target === e.currentTarget && onClose()}>
      <form className="modal" role="dialog" aria-modal="true" style={{ maxWidth: width }} onSubmit={submit} noValidate>
        <div className="modal-h">
          <h3>{title}</h3>
          <button type="button" className="x" aria-label="Đóng" onClick={onClose}>×</button>
        </div>
        <div className="modal-b">{children}</div>
        <div className="modal-f">{footer}</div>
      </form>
    </div>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return children ? (
    <div className="login-err" role="alert" style={{ display: "block" }}>{children}</div>
  ) : null;
}

export function OkBox({ children }: { children: ReactNode }) {
  return children ? (
    <div
      role="status"
      style={{
        background: "var(--ok-bg)", color: "var(--ok)", border: "1px solid var(--ok-bd)",
        borderRadius: 8, padding: "10px 14px", fontSize: 13, marginBottom: 12,
      }}
    >
      {children}
    </div>
  ) : null;
}

interface FieldProps {
  label: string;
  value: string;
  onChange?: (v: string) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  min?: number;
}

export function Field({ label, value, onChange, ...input }: FieldProps) {
  return (
    <div className="field">
      <label>
        {label}
        <input
          {...input}
          className="inp"
          style={{ marginTop: 6, fontWeight: 400 }}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
        />
      </label>
    </div>
  );
}

interface TextAreaProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows: number;
  placeholder?: string;
}

export function TextArea({ label, value, onChange, ...area }: TextAreaProps) {
  return (
    <div className="field">
      <label>
        {label}
        <textarea
          {...area}
          className="inp"
          style={{ marginTop: 6, width: "100%", fontWeight: 400, resize: "vertical" }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}
