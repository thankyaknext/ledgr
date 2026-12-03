import { ShieldCheck, ShieldAlert } from "lucide-react";

/** Plain-language expectations for shop owners. Mirrored in the README. */
export function AntiFraudExplainer() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="rounded-lg border border-border p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck className="size-4 text-success" aria-hidden /> What this prevents
        </div>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>Clocking in from home, the parking lot down the road, or anywhere outside the circle with a normal phone.</li>
          <li>Changing the clock-in time: the time always comes from the server, never the phone.</li>
          <li>Tampering with the app to say “I&apos;m inside”: the server measures the distance itself.</li>
          <li>Double punches from repeated taps or bad Wi-Fi.</li>
          <li>Buddy punching from another person&apos;s phone goes unnoticed less often: new devices are flagged.</li>
          <li>With the entrance code on: clocking in without physically seeing the screen at the door.</li>
          <li>With a trusted shop connection: clocking in from elsewhere with a blurry location. Weak-GPS punches only pass on the shop&apos;s own internet.</li>
        </ul>
      </div>
      <div className="rounded-lg border border-border p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <ShieldAlert className="size-4 text-warning" aria-hidden /> What it cannot fully prevent
        </div>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>
            A determined person with a modified phone or a “fake GPS” app can make the browser report any location. No website
            can fully stop this.
          </li>
          <li>Someone handing their login to a co-worker who is on site.</li>
          <li>
            Instead, suspicious punches (repeated exact coordinates, too-perfect accuracy, impossible travel, unknown devices)
            are <strong>flagged for review</strong>, never silently accepted. That makes casual cheating easy to catch and hard
            to repeat.
          </li>
          <li>For the strongest protection, turn on the rotating entrance code below.</li>
        </ul>
      </div>
    </div>
  );
}
