import { createClient, processLock } from "@supabase/supabase-js";
import { capturePasswordRecovery } from "./password-recovery";
import { browserSupabaseUrl, isDevPreview } from "./dev-supabase";

capturePasswordRecovery();

export const supabase = createClient(
  browserSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL!),
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
    auth: {
      storageKey: `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split(".")[0]}-auth-token`,
      ...(isDevPreview() ? { lock: processLock } : {}),
    },
  },
);
