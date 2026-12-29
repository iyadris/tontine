import { redirect } from "next/navigation";

/** R72 : plus d'activation ; l'ancienne adresse mène au plafond d'assurance. */
export default function InsuranceSettingsPage() {
  redirect("/insurance/ceiling");
}
