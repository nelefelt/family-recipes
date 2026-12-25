"use client";

// Shown to a signed-in user whose email is not on the family allowlist.

import { InteractionStatus } from "@azure/msal-browser";
import { useMsal } from "@azure/msal-react";
import { ChefHat } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export const NoAccessScreen = () => {
  const { instance, accounts, inProgress } = useMsal();
  const account = instance.getActiveAccount() ?? accounts[0];

  const handleLogout = async () => {
    if (!account) return;

    try {
      await instance.logoutRedirect({ account });
    } catch {
      toast.error("Utloggningen misslyckades. Försök igen.");
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-12">
      <div className="flex flex-col items-center text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary shadow-sm ring-1 ring-primary/5">
          <ChefHat aria-hidden="true" className="size-7" />
        </div>

        <h1 className="mt-10 font-heading text-4xl leading-[1.1] font-medium tracking-tight text-balance text-foreground">
          Du har inte tillgång ännu
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-pretty text-muted-foreground">
          Appen är bara för familjen. Be den som sköter appen att lägga till din e-postadress, och logga sedan in
          igen.
        </p>
        {account?.username ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Inloggad som <span className="font-medium break-all text-foreground">{account.username}</span>
          </p>
        ) : null}
      </div>

      <Button
        type="button"
        variant="outline"
        onClick={() => void handleLogout()}
        disabled={inProgress !== InteractionStatus.None}
        className="mt-10 h-14 w-full rounded-2xl text-base font-semibold"
      >
        Logga ut
      </Button>
    </main>
  );
};
