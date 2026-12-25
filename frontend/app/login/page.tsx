import { LoginForm, type LoginMode } from "@/components/auth/login-form";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Connexion | The Good Spot",
};

const MODES: Record<string, LoginMode> = { inscription: "signup", oubli: "forgot" };

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { mode } = await searchParams;
  return <LoginForm initialMode={(typeof mode === "string" && MODES[mode]) || "signin"} />;
}
