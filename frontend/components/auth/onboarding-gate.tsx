"use client";

import { AuthLayout } from "@/components/auth-layout";
import { OnboardingWizard } from "@/components/onboarding-wizard";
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
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      if (!session?.user.id) {
        router.replace("/login");
        return;
      }
      setUserId(session.user.id);
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <AuthLayout>
      {userId ? (
        <OnboardingWizard userId={userId} />
      ) : (
        <p role="status" className="text-muted-foreground">
          Chargement…
        </p>
      )}
    </AuthLayout>
  );
}
