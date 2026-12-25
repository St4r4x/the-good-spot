import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nouveau mot de passe | The Good Spot",
};

export default function ResetPasswordPage() {
  return <ResetPasswordForm />;
}
