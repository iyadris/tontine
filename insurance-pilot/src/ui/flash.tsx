"use client";

import { CheckCircle2 } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { Dict } from "@/i18n";

/** R79 : au retour, un mot confirme ce qui vient d'être fait (`?flash=`), puis s'efface. */
export function Flash({ texts }: { texts: Dict["flash"] }) {
  const params = useSearchParams();
  const path = usePathname();
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    const key = params.get("flash");
    if (!key) return;
    if (Object.hasOwn(texts, key)) setMessage(texts[key as keyof typeof texts]);
    const rest = new URLSearchParams(params);
    rest.delete("flash");
    window.history.replaceState(null, "", rest.size ? `${path}?${rest}` : path);
  }, [params, path, texts]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(t);
  }, [message]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex justify-center px-4 print:hidden">
      {message && (
        <p className="flex items-center gap-2 rounded-xl bg-bar px-4 py-3 text-sm font-semibold text-bar-ink shadow-[0_12px_32px_rgba(8,26,46,.3)]">
          <CheckCircle2 className="h-4 w-4 flex-none" />
          {message}
        </p>
      )}
    </div>
  );
}
