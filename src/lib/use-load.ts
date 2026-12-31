import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { errorMessage } from "./supabase";

/**
 * Tải dữ liệu khi mở trang. `load` phải giữ nguyên giữa các lần vẽ (khai báo ngoài component
 * hoặc bọc useCallback); đổi `load` thì tải lại.
 */
export function useLoad<T>(load: () => Promise<T>): {
  data: T | null;
  setData: Dispatch<SetStateAction<T | null>>;
  error: string;
  reload: () => Promise<void>;
} {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setError("");
    try {
      setData(await load());
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [load]);

  useEffect(() => {
    let live = true;
    setData(null);
    setError("");
    load().then(
      (d) => live && setData(d),
      (e: unknown) => live && setError(errorMessage(e)),
    );
    return () => {
      live = false;
    };
  }, [load]);

  return { data, setData, error, reload };
}
