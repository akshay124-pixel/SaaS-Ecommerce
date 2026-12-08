"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { useAction } from "@/lib/ui/use-action";
import { changeThemeAction } from "@/server/actions/merchant/site";

export type ThemeCard = { id: string; name: string; tagline: string; description: string; bestFor: string[]; swatch: string[]; premium: boolean; locked: boolean; deprecated: boolean };

export function ThemeGallery({ storeId, themes, current, canEdit, onApplied }: { storeId: string; themes: ThemeCard[]; current: string; canEdit: boolean; onApplied?: () => void }) {
  const [pick, setPick] = useState<ThemeCard | null>(null);
  const [applyTemplate, setApplyTemplate] = useState(false);
  const act = useAction(changeThemeAction, { silent: true, success: (_d) => "Theme applied to your draft. Publish to make it live.", onSuccess: () => { setPick(null); onApplied?.(); } });
  return (
    <>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {themes.map((t) => {
          const isCurrent = t.id === current;
          return (
            <Card key={t.id} className={isCurrent ? "border-brand ring-1 ring-brand" : ""}>
              <div className="flex h-28 overflow-hidden rounded-t-xl" aria-hidden>
                {t.swatch.map((c, i) => (
                  <span key={i} className="flex-1" style={{ background: c }} />
                ))}
              </div>
              <CardBody className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{t.name}</h3>
                  {isCurrent ? <Badge tone="brand">Current</Badge> : null}
                  {t.premium ? <Badge tone="warning">Premium</Badge> : null}
                  {t.deprecated ? <Badge>Retiring</Badge> : null}
                </div>
                <p className="text-sm font-medium text-fg-muted">{t.tagline}</p>
                <p className="text-sm text-fg-muted">{t.description}</p>
                {t.bestFor.length ? <p className="text-xs text-fg-subtle">Best for: {t.bestFor.join(", ")}</p> : null}
                {canEdit ? (
                  isCurrent ? (
                    <Button asChild variant="outline" className="w-full">
                      <Link href={`/merchant/${storeId}/builder`}>Customise</Link>
                    </Button>
                  ) : t.locked ? (
                    <Button asChild variant="outline" className="w-full">
                      <Link href={`/merchant/${storeId}/billing`}>
                        <Lock /> Upgrade to use
                      </Link>
                    </Button>
                  ) : (
                    <Button variant="outline" className="w-full" onClick={() => { setApplyTemplate(false); setPick(t); }}>
                      Use {t.name}
                    </Button>
                  )
                ) : null}
              </CardBody>
            </Card>
          );
        })}
      </div>
      <Dialog open={!!pick} onOpenChange={(o) => !o && setPick(null)}>
        {pick ? (
          <DialogContent title={`Switch to ${pick.name}?`} description="Your live store doesn't change until you publish. A checkpoint of the current design is saved so you can restore it from the builder's history.">
            <div className="space-y-4">
              {act.error ? <Alert tone="danger">{act.error}</Alert> : null}
              <ul className="space-y-1 text-sm text-fg-muted">
                <li className="flex gap-2"><Check className="size-4 text-success" /> Products, orders, pages and menus are kept</li>
                <li className="flex gap-2"><Check className="size-4 text-success" /> Your brand colours carry over</li>
              </ul>
              <Checkbox checked={applyTemplate} onChange={(e) => setApplyTemplate(e.target.checked)} label="Also replace my homepage with this theme's starter layout" description="Leave unticked to keep your current homepage sections." />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setPick(null)}>
                  Cancel
                </Button>
                <Button loading={act.pending} onClick={() => act.run(storeId, pick.id, applyTemplate)}>
                  Switch theme
                </Button>
              </div>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
