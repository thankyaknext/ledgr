/** Printable pages: no app menu or bars, just the page and a small toolbar that doesn't print. */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-band px-4 py-4 print:bg-white print:p-0">{children}</div>;
}
