import { redirect } from "next/navigation";

/** Les modifications vivent maintenant avec les événements. */
export default function ChangesPage() {
  redirect("/insurance/events");
}
