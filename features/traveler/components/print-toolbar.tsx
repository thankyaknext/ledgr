"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Download, Printer, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { FormAlert } from "@/components/ui/form-alert";
import { ViewPills } from "@/components/workspace/view-tabs";
import { replaceTravelerQr } from "../actions";

function download(name: string, href: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** On-screen controls for the print page. Hidden when printing. */
export function PrintToolbar({
  shortId,
  workOrderId,
  number,
  layout,
  svg,
}: {
  shortId: string;
  workOrderId: string;
  number: string;
  layout: "sheet" | "labels";
  svg: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  const png = () => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 1200;
      const g = c.getContext("2d")!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      download(`${number}-traveler-qr.png`, c.toDataURL("image/png"));
    };
    img.src = svgUrl;
  };

  return (
    <div className="mx-auto mb-4 flex max-w-[8.5in] flex-wrap items-center gap-2 print:hidden">
      <Button asChild variant="ghost">
        <Link href={`/t/${shortId}`}><ArrowLeft /> Traveler</Link>
      </Button>
      <ViewPills
        label="Print layout"
        active={layout}
        items={[
          { key: "sheet", label: "Traveler sheet", href: `/t/${shortId}/print` },
          { key: "labels", label: "QR stickers", href: `/t/${shortId}/print?layout=labels` },
        ]}
      />
      <div className="ml-auto flex flex-wrap gap-2">
        <Button variant="secondary" onClick={png}><Download /> PNG</Button>
        <Button variant="secondary" onClick={() => download(`${number}-traveler-qr.svg`, svgUrl)}><Download /> SVG</Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="secondary"><RefreshCw /> Replace QR</Button>
          </DialogTrigger>
          <DialogContent title="Replace this job's QR code?">
            <div className="space-y-4">
              {error ? <FormAlert>{error}</FormAlert> : null}
              <p className="text-sm">
                Use this if a printout is lost, damaged or got onto the wrong job. Every printout made before now stops working: scanning one shows
                &ldquo;This printout was replaced&rdquo; and nothing can be confirmed from it. Nothing already recorded changes.
              </p>
              <Button
                className="w-full"
                size="lg"
                loading={pending}
                onClick={() =>
                  start(async () => {
                    setError(null);
                    const res = await replaceTravelerQr(workOrderId, shortId);
                    if (!res.ok) return setError(res.error);
                    toast.success(res.message ?? "Replaced");
                    setOpen(false);
                    router.refresh();
                  })
                }
              >
                Replace QR code
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        <Button onClick={() => window.print()}><Printer /> Print</Button>
      </div>
    </div>
  );
}
