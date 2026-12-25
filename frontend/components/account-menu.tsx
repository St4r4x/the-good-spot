"use client";

import { supabase } from "@/lib/supabase/client";
import { LogOut } from "lucide-react";

export function AccountMenu({ email }: { email: string }) {
  return (
    <button
      type="button"
      onClick={() => supabase?.auth.signOut()}
      title={`Se déconnecter (${email})`}
      aria-label={`Se déconnecter (${email})`}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
    >
      <LogOut aria-hidden className="size-5" />
    </button>
  );
}
