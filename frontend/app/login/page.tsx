import { LoginFormFromUrl } from "@/components/auth/login-form";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Connexion | The Good Spot",
};

export default function LoginPage() {
  // The end of the address is only known in the browser.
  return (
    <Suspense>
      <LoginFormFromUrl />
    </Suspense>
  );
}
