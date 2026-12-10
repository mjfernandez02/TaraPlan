import { useEffect, type Dispatch, type SetStateAction } from "react";

export default function useNoticeTimeout(
  notice: string,
  setNotice: Dispatch<SetStateAction<string>>,
) {
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4500);
    return () => window.clearTimeout(timer);
  }, [notice, setNotice]);
}
