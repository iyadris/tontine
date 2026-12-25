import { redirect } from "next/navigation";

/** Les événements assurables sont passés dans le module Assurance. */
export default function SettingsEventsPage() {
  redirect("/insurance/events");
}
