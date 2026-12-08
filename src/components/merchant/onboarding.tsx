"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/ui/use-action";
import { completeOnboardingStepAction } from "@/server/actions/merchant/store";

/** Marks the current setup step as done and moves on. Each form above saves on its own. */
export function OnboardingContinue({ storeId, step, next }: { storeId: string; step: string; next: string | null }) {
  const router = useRouter();
  const act = useAction(completeOnboardingStepAction, { onSuccess: () => router.push(next ? `/merchant/${storeId}/onboarding?step=${next}` : `/merchant/${storeId}`) });
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
      <Button asChild variant="ghost">
        <Link href={`/merchant/${storeId}`}>Finish later</Link>
      </Button>
      <Button loading={act.pending} onClick={() => act.run(storeId, step)}>
        {next ? "Continue" : "Finish setup"}
      </Button>
    </div>
  );
}
