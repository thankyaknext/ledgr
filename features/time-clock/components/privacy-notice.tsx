"use client";
import * as React from "react";
import { MapPin } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { acknowledgePrivacy } from "@/features/time-clock/privacy-actions";

export function PrivacyText() {
  return (
    <div className="space-y-3 text-sm text-text">
      <p>
        When you tap <strong>Clock in</strong> or <strong>Clock out</strong>, this app asks your device for its location
        <strong> once</strong> to confirm you are at the shop.
      </p>
      <ul className="list-disc space-y-1.5 pl-5 text-muted">
        <li>There is no background or continuous tracking. Location is never read at any other time.</li>
        <li>
          Stored with each punch: the coordinates, their accuracy, the distance to the site, your browser&apos;s
          user-agent, an anonymized device ID and your IP address.
        </li>
        <li>Only you, your supervisors and your shop&apos;s admins can see this information.</li>
        <li>It is used to verify attendance and to spot errors or misuse, nothing else.</li>
      </ul>
    </div>
  );
}

export function PrivacyNotice() {
  const [open, setOpen] = React.useState(true);
  const [pending, start] = React.useTransition();
  return (
    <Dialog open={open} onOpenChange={() => undefined}>
      <DialogContent title="How location is used" description="Please read once before your first clock-in.">
        <div className="mb-4 flex size-10 items-center justify-center rounded-md bg-accent-soft text-accent">
          <MapPin className="size-5" aria-hidden />
        </div>
        <PrivacyText />
        <Button
          className="mt-6 w-full"
          size="lg"
          loading={pending}
          onClick={() =>
            start(async () => {
              await acknowledgePrivacy();
              setOpen(false);
            })
          }
        >
          I understand
        </Button>
      </DialogContent>
    </Dialog>
  );
}
