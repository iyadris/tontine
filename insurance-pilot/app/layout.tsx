import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { getDict, getLang } from "@/i18n";
import { PickerProvider } from "@/ui/pickers";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const d = await getDict();
  return { title: { default: d.app.name, template: `%s · ${d.app.name}` }, description: d.app.tagline };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0B7BEA" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get("theme")?.value;
  const d = await getDict();
  const texts = { locale: d.locale, previous: d.common.previous, next: d.common.next, ...d.pickers, errors: d.validation };
  return (
    <html lang={await getLang()} data-theme={theme === "light" || theme === "dark" ? theme : undefined} className={jakarta.variable}>
      <body>
        <PickerProvider texts={texts}>{children}</PickerProvider>
      </body>
    </html>
  );
}
