"use client";

import { AuthLayout } from "@/components/auth-layout";
import { OnboardingWizard } from "@/components/onboarding-wizard";
import { accountAccess } from "@/lib/profile";
import { supabase } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function OnboardingGate() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      router.replace("/login");
      return;
    }
    let cancelled = false;
    async function open(id: string) {
      const [profile, workplaces] = await Promise.all([
        supabase!.from("profiles").select("*").eq("user_id", id).maybeSingle(),
        supabase!.from("workplaces").select("*").eq("user_id", id).maybeSingle(),
      ]);
      if (cancelled) return;
      // The answers of a complete account are in the app, which also says when it cannot be read.
      if (accountAccess(profile, workplaces) === "onboarding") setUserId(id);
      else router.replace("/app");
    }
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      if (session) open(session.user.id);
      else router.replace("/login");
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (userId) return <OnboardingWizard userId={userId} />;
  return (
    <AuthLayout isQuestion>
      <p role="status" className="pt-2 text-muted-foreground">
        Chargement…
      </p>
    </AuthLayout>
  );
}
