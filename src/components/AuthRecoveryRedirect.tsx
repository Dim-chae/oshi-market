"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { passwordRecoveryPending, setPasswordRecoveryPending } from "@/lib/password-recovery";
import { navigateAuth } from "@/lib/auth-navigation";
import { supabase } from "@/lib/supabase";

export function AuthRecoveryRedirect() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (new URL(document.URL).pathname === "/login/password") return;
    let active = true;
    const redirect = () => { if (active) navigateAuth(router, "/login/password", true); };
    const { data } = supabase.auth.onAuthStateChange(event => {
      if (event === "PASSWORD_RECOVERY") { setPasswordRecoveryPending(true); redirect(); }
    });
    if (passwordRecoveryPending()) void supabase.auth.getSession().then(redirect);
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [pathname, router]);

  return null;
}
