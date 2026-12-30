import type { ReactNode } from "react";
import { SideLink } from "./menu";

export interface SideItem {
  href: string;
  label: string;
  icon: ReactNode;
  exact?: boolean;
  exclude?: string[];
}

/** R42 : un module = son menu latéral court + sa page. Sur mobile, le menu devient une barre d'onglets. */
export function ModuleShell({ title, icon, items, children }: { title: string; icon: ReactNode; items: SideItem[]; children: ReactNode }) {
  return (
    <div className="lg:grid lg:min-h-[calc(100vh-4rem)] lg:grid-cols-[248px_minmax(0,1fr)] print:block">
      <aside className="border-b border-line bg-side lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:border-b-0 lg:border-r print:hidden">
        <div className="hidden items-center gap-2.5 px-5 pb-3 pt-6 lg:flex">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-on-primary">{icon}</span>
          <span className="text-[15px] font-bold">{title}</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 py-2 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:py-1">
          {items.map((it) => (
            <SideLink key={it.href} href={it.href} icon={it.icon} exact={it.exact} exclude={it.exclude}>
              {it.label}
            </SideLink>
          ))}
        </nav>
      </aside>
      <main className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9 print:max-w-none print:p-0">{children}</main>
    </div>
  );
}
