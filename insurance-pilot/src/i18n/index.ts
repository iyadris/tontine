import { cookies } from "next/headers";
import { en } from "./en";
import { fr, type Dict } from "./fr";

export type Lang = "fr" | "en";
export type { Dict };

const dicts: Record<Lang, Dict> = { fr, en };

export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get("lang")?.value;
  return value === "en" ? "en" : "fr";
}

export async function getDict(): Promise<Dict> {
  return dicts[await getLang()];
}

export { fmt } from "./format";
