import { OnboardingGate } from "@/components/auth/onboarding-gate";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Votre recherche | The Good Spot",
};

export default function OnboardingPage() {
  return <OnboardingGate />;
}
