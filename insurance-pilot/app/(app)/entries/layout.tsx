import type { ReactNode } from "react";

/** R96 : la fiche de saisie est un module d'un seul écran, sans menu latéral : la largeur sert aux rubriques. */
export default function EntriesLayout({ children }: { children: ReactNode }) {
  return <main className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">{children}</main>;
}
