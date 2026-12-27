"use client";

import { PasswordField } from "@/components/auth/password-field";
import { AuthLayout } from "@/components/auth-layout";
import { FieldError } from "@/components/field-error";
import { PageTitle } from "@/components/sub-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "@/lib/auth-errors";
import { pageUrl } from "@/lib/site";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { CheckCircle2, MailCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

type LoginMode = "signin" | "signup" | "forgot";

const TEXTS: Record<LoginMode, { title: string; intro: string; submit: string; sent?: string }> = {
  signin: {
    title: "Content de vous revoir",
    intro: "Votre zone et vos logements vous attendent.",
    submit: "Se connecter",
  },
  signup: {
    title: "D'abord, un compte",
    intro:
      "Il garde votre zone et vos logements, sur tous vos écrans. Ensuite, quatre questions et votre zone s'affiche.",
    submit: "Créer mon compte",
  },
  forgot: {
    title: "Mot de passe oublié",
    intro: "Indiquez votre email : vous recevrez un lien pour en choisir un nouveau.",
    submit: "Envoyer le lien",
    sent: "Email envoyé. Ouvrez le lien reçu pour choisir un nouveau mot de passe.",
  },
};

// In links to this page.
const MODES = new Map<string | null, LoginMode>([
  ["inscription", "signup"],
  ["oubli", "forgot"],
]);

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

function AlreadySignedUp({ onSignIn }: { onSignIn: () => void }) {
  return (
    <p className="text-sm text-muted-foreground">
      Déjà un compte ?{" "}
      <button type="button" onClick={onSignIn} className={LINK}>
        Se connecter
      </button>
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

const TITLE = "text-3xl";
const toApp = () => ({ emailRedirectTo: pageUrl("/app/") });

type EmailToOpenProps = { email: string; onChangeEmail: () => void; onSignIn: () => void };

// What comes next is in their inbox. Nothing says so when the address already had an account,
// so signing in stays one tap away.
function EmailToOpen({ email, onChangeEmail, onSignIn }: EmailToOpenProps) {
  const [error, setError] = useState<string | null>(null);
  const [isResent, setIsResent] = useState(false);
  const [isSending, setIsSending] = useState(false);

  async function handleResend() {
    setError(null);
    setIsResent(false);
    setIsSending(true);
    const { error } = await supabase!.auth.resend({ type: "signup", email, options: toApp() });
    setIsSending(false);
    if (error) setError(authErrorMessage(error));
    else setIsResent(true);
  }

  return (
    <div className="flex flex-col items-start pt-6">
      <MailCheck aria-hidden className="size-11 text-primary" />
      <PageTitle isMain className={cn(TITLE, "pt-5")}>
        Ouvrez l&apos;email que nous venons d&apos;envoyer
      </PageTitle>
      <p className="pt-3 text-[17px] leading-relaxed">
        Il est parti à <strong className="wrap-anywhere">{email}</strong>. Son lien confirme votre
        adresse et ouvre la première question.
      </p>
      <div className="mt-7 flex w-full flex-col border-t border-border pt-4">
        <h2 className="text-[17px] font-bold">Rien reçu ?</h2>
        <p className="pt-1 pb-4 text-muted-foreground">
          Regardez dans les indésirables, ou demandez-en un autre.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={handleResend}
          disabled={isSending}
          className="h-12"
        >
          {isSending ? "Un instant…" : "Renvoyer l'email"}
        </Button>
        <FieldError className="pt-3">{error}</FieldError>
        {isResent && (
          <div className="pt-3">
            <Confirmation>Email renvoyé.</Confirmation>
          </div>
        )}
      </div>
      <button type="button" onClick={onChangeEmail} className={cn(LINK, "mt-2 no-underline")}>
        Changer d&apos;adresse
      </button>
      <AlreadySignedUp onSignIn={onSignIn} />
    </div>
  );
}

export function LoginFormFromUrl() {
  return <LoginForm initialMode={MODES.get(useSearchParams().get("mode")) ?? "signin"} />;
}

function LoginForm({ initialMode }: { initialMode: LoginMode }) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSent, setIsSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) router.replace("/app");
    });
  }, [router]);

  function resetMessages() {
    setError(null);
    setIsSent(false);
  }

  function switchMode(next: LoginMode) {
    setMode(next);
    resetMessages();
  }

  function authenticate() {
    const auth = supabase!.auth;
    if (mode === "signin") return auth.signInWithPassword({ email, password });
    if (mode === "signup") {
      return auth.signUp({ email, password, options: toApp() });
    }
    return auth.resetPasswordForEmail(email, { redirectTo: pageUrl("/reset-password/") });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    resetMessages();
    setIsLoading(true);
    const { data, error } = await authenticate();
    setIsLoading(false);
    if (error) setError(authErrorMessage(error));
    else if (data && "session" in data && data.session) router.push("/app");
    else setIsSent(true);
  }

  async function handleGoogle() {
    resetMessages();
    const { error } = await supabase!.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: pageUrl("/app/") },
    });
    if (error) setError(authErrorMessage(error));
  }

  if (!supabase) return null;

  if (isSent && mode === "signup") {
    return (
      <AuthLayout>
        <EmailToOpen
          email={email}
          onChangeEmail={resetMessages}
          onSignIn={() => switchMode("signin")}
        />
      </AuthLayout>
    );
  }

  const { title, intro, submit, sent } = TEXTS[mode];
  return (
    <AuthLayout>
      <div className="flex flex-col gap-5">
        <div>
          <PageTitle isMain takesFocus={false} className={TITLE}>
            {title}
          </PageTitle>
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
          <FieldError>{error}</FieldError>
          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading ? "Un instant…" : submit}
          </Button>
          {isSent && sent && <Confirmation>{sent}</Confirmation>}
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
            <AlreadySignedUp onSignIn={() => switchMode("signin")} />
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
