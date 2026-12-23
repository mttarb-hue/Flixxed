import LegalDocument from "@/components/LegalDocument";
import { privacyPolicyContent } from "@/lib/legal/privacyPolicy";

export const metadata = {
  title: "Privacy Policy — Flixxed",
};

export default function PrivacyPage() {
  return <LegalDocument title="Privacy Policy" body={privacyPolicyContent} />;
}