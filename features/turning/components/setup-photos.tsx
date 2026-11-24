"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { addSetupPhoto, removeSetupPhoto } from "../setup-actions";

export function SetupPhotos({ orgId, setupId, photos, editable }: { orgId: string; setupId: string; photos: { id: string; url: string | null; caption: string | null }[]; editable: boolean }) {
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    const supabase = createClient();
    for (const file of Array.from(files).slice(0, 6)) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`${file.name} is larger than 10 MB.`);
        continue;
      }
      const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = `${orgId}/setups/${setupId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("shop-photos").upload(path, file, { contentType: file.type || "image/jpeg", upsert: false });
      if (error) {
        toast.error("Upload failed. Check your connection and try again.");
        continue;
      }
      const res = await addSetupPhoto(setupId, path);
      if (!res.ok) toast.error(res.error);
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
    router.refresh();
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Photos</h2>
        {editable ? (
          <>
            <input ref={inputRef} type="file" accept="image/*" capture="environment" multiple className="sr-only" id={`photos-${setupId}`} onChange={(e) => void onFiles(e.target.files)} />
            <Button asChild variant="secondary" size="sm" aria-busy={busy}>
              <label htmlFor={`photos-${setupId}`} className="cursor-pointer"><Camera /> {busy ? "Uploading…" : "Add photo"}</label>
            </Button>
          </>
        ) : null}
      </div>
      {photos.length === 0 ? (
        <p className="text-sm text-muted">{editable ? "Photograph the jaws, stop and tool layout so the next setup is faster." : "No photos."}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <li key={p.id} className="group relative overflow-hidden rounded-md border border-border">
              {p.url ? (
                <a href={p.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.caption ?? "Setup photo"} className="aspect-square w-full object-cover" loading="lazy" />
                </a>
              ) : (
                <div className="flex aspect-square items-center justify-center bg-surface text-xs text-muted">Unavailable</div>
              )}
              {editable ? (
                <button
                  type="button"
                  className="absolute right-1 top-1 flex size-9 items-center justify-center rounded-md bg-canvas/90 text-danger"
                  aria-label="Remove photo"
                  onClick={async () => {
                    const res = await removeSetupPhoto(p.id);
                    if (!res.ok) toast.error(res.error);
                    router.refresh();
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
