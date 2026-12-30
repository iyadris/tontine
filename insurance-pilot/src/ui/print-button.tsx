"use client";

import { Printer } from "lucide-react";
import { Button } from "./index";

/** R100 : ouvre la fenêtre d'impression ; le titre donné devient le nom proposé pour le PDF. */
export function PrintButton({ label, fileName }: { label: string; fileName: string }) {
  const print = () => {
    const title = document.title;
    document.title = fileName;
    window.addEventListener("afterprint", () => (document.title = title), { once: true });
    window.print();
  };
  return (
    <Button type="button" variant="soft" onClick={print}>
      <Printer className="h-4 w-4" />
      {label}
    </Button>
  );
}
