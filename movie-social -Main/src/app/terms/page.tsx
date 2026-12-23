import LegalDocument from "@/components/LegalDocument";
import { termsConditionsContent } from "@/lib/legal/termsConditions";

export const metadata = {
  title: "Terms & Conditions — Flixxed",
};

export default function TermsPage() {
  return <LegalDocument title="Terms & Conditions" body={termsConditionsContent} />;
}