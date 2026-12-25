"use client";

import { PasswordField } from "@/components/auth/password-field";
import { AuthLayout } from "@/components/auth-layout";
import { Button, buttonVariants } from "@/components/ui/button";
import { authErrorMessage, hasAuthError } from "@/lib/auth-errors";
import { supabase } from "@/lib/supabase/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function ResetPasswordForm() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    if (hasAuthError(window.location.href)) {
      // Only the browser knows the URL's fragment, hence the effect.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setExpired(true);
      return;
    }
    let settled = false;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session && !settled) {
        settled = true;
        setReady(true);
      }
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        settled = true;
        setReady(true);
      }
    });

    // ponytail: 8s (was 3s) covers slow mobile/cold-start redirects. One bounded
    // retry on visibilitychange handles email clients that open the link in a
    // background tab (settling only starts once the tab is foregrounded) — but
    // it fires at most once, so a genuinely invalid link still expires instead
    // of hanging forever.
    let retried = false;
    let timeout = setTimeout(onTimeout, 8000);

    function onTimeout() {
      if (settled) return;
      if (!retried && document.visibilityState === "hidden") {
        retried = true;
        timeout = setTimeout(onTimeout, 8000);
        return;
      }
      setExpired(true);
    }

    return () => {
      subscription.subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    const { error } = await supabase!.auth.updateUser({ password });
    setIsLoading(false);
    if (error) {
      setError(authErrorMessage(error));
      return;
    }
    router.push("/app");
  }

  if (!supabase) return null;

  if (expired) {
    return (
      <AuthLayout>
        <h1 className="font-heading text-3xl font-bold text-balance">Ce lien n&apos;est plus valable</h1>
        <p className="mt-2 mb-6 text-muted-foreground">
          Il a expiré ou a déjà servi. Demandez-en un nouveau, il arrive par email.
        </p>
        <Link href="/login?mode=oubli" className={buttonVariants()}>
          Recevoir un nouveau lien
        </Link>
      </AuthLayout>
    );
  }

  if (!ready) {
    return (
      <AuthLayout>
        <p role="status" className="text-muted-foreground">
          Vérification du lien…
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <h1 className="font-heading text-3xl font-bold text-balance">
          Choisissez un nouveau mot de passe
        </h1>
        <PasswordField
          id="new-password"
          label="Nouveau mot de passe"
          value={password}
          onChange={setPassword}
          isNew
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading ? "Un instant…" : "Enregistrer"}
        </Button>
      </form>
    </AuthLayout>
  );
}
