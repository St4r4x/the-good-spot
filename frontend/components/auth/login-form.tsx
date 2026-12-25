"use client";

import { PasswordField } from "@/components/auth/password-field";
import { AuthLayout } from "@/components/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "@/lib/auth-errors";
import { supabase } from "@/lib/supabase/client";
import { CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

export type LoginMode = "signin" | "signup" | "forgot";

const TEXTS: Record<LoginMode, { title: string; intro: string; submit: string }> = {
  signin: {
    title: "Content de vous revoir",
    intro: "Votre zone et vos logements vous attendent.",
    submit: "Se connecter",
  },
  signup: {
    title: "Gardez votre recherche sous la main",
    intro: "Un compte gratuit retrouve votre zone et vos logements sur tous vos écrans.",
    submit: "Créer mon compte",
  },
  forgot: {
    title: "Mot de passe oublié",
    intro: "Indiquez votre email : vous recevrez un lien pour en choisir un nouveau.",
    submit: "Envoyer le lien",
  },
};

const LINK =
  "inline-flex min-h-11 cursor-pointer items-center rounded-sm font-semibold text-primary underline underline-offset-2 focus-visible:ring-3 focus-visible:ring-ring/50";

function Confirmation({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="flex items-start gap-2 text-sm font-semibold text-primary">
      <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}

function GoogleLogo() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-5">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function LoginForm({ initialMode }: { initialMode: LoginMode }) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) router.replace("/app");
    });
  }, [router]);

  function resetMessages() {
    setError(null);
    setConfirmationSent(false);
    setResetSent(false);
  }

  function switchMode(next: LoginMode) {
    setMode(next);
    resetMessages();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    resetMessages();
    setIsLoading(true);
    if (mode === "forgot") return sendResetLink();
    if (mode === "signin") {
      const { error } = await supabase!.auth.signInWithPassword({ email, password });
      setIsLoading(false);
      if (error) {
        setError(authErrorMessage(error));
        return;
      }
      router.push("/app");
      return;
    }
    const { data, error } = await supabase!.auth.signUp({ email, password });
    setIsLoading(false);
    if (error) {
      setError(authErrorMessage(error));
      return;
    }
    if (!data.session) {
      setConfirmationSent(true);
    } else {
      router.push("/app");
    }
  }

  async function sendResetLink() {
    const { error } = await supabase!.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setIsLoading(false);
    if (error) {
      setError(authErrorMessage(error));
      return;
    }
    setResetSent(true);
  }

  async function handleGoogle() {
    resetMessages();
    const { error } = await supabase!.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/app` },
    });
    if (error) setError(authErrorMessage(error));
  }

  if (!supabase) return null;

  const { title, intro, submit } = TEXTS[mode];
  return (
    <AuthLayout>
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="font-heading text-3xl leading-tight font-bold text-balance">{title}</h1>
          <p className="mt-2 text-muted-foreground">{intro}</p>
        </div>
        {mode !== "forgot" && (
          <>
            <Button type="button" variant="outline" onClick={handleGoogle}>
              <GoogleLogo />
              Continuer avec Google
            </Button>
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              ou par email
              <span className="h-px flex-1 bg-border" />
            </div>
          </>
        )}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          {mode !== "forgot" && (
            <PasswordField
              key={mode}
              id="login-password"
              label="Mot de passe"
              value={password}
              onChange={setPassword}
              isNew={mode === "signup"}
            />
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading ? "Un instant…" : submit}
          </Button>
          {resetSent && (
            <Confirmation>
              Email envoyé. Ouvrez le lien reçu pour choisir un nouveau mot de passe.
            </Confirmation>
          )}
          {confirmationSent && (
            <Confirmation>
              Compte créé. Confirmez votre adresse avec le lien reçu par email, puis connectez-vous.
            </Confirmation>
          )}
        </form>
        <div className="flex flex-col items-start text-sm text-muted-foreground">
          {mode === "signin" && (
            <>
              <button type="button" onClick={() => switchMode("forgot")} className={LINK}>
                Mot de passe oublié ?
              </button>
              <p>
                Pas encore de compte ?{" "}
                <button type="button" onClick={() => switchMode("signup")} className={LINK}>
                  Créer un compte
                </button>
              </p>
            </>
          )}
          {mode === "signup" && (
            <p>
              Déjà un compte ?{" "}
              <button type="button" onClick={() => switchMode("signin")} className={LINK}>
                Se connecter
              </button>
            </p>
          )}
          {mode === "forgot" && (
            <button type="button" onClick={() => switchMode("signin")} className={LINK}>
              Retour à la connexion
            </button>
          )}
        </div>
      </div>
    </AuthLayout>
  );
}
