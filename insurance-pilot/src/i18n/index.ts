import { cookies } from "next/headers";
import { cache } from "react";
import { insurance } from "@/server/container";
import { en } from "./en";
import { fr, type Dict } from "./fr";

export type Lang = "fr" | "en";
export type { Dict };

const dicts: Record<Lang, Dict> = { fr, en };

export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get("lang")?.value;
  return value === "en" ? "en" : "fr";
}

/** R101 : lu une fois par page. Un souci de base ne doit pas empêcher d'afficher les textes. */
const shortAmounts = cache(async () => {
  try {
    return (await (await insurance()).association.get()).shortAmounts;
  } catch (error) {
    console.error(error);
    return false;
  }
});

export async function getDict(): Promise<Dict> {
  return { ...dicts[await getLang()], shortAmounts: await shortAmounts() };
}

export { fmt } from "./format";
