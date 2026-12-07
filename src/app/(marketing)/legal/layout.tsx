import { Alert } from "@/components/ui/alert";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="container-app max-w-3xl py-16">
      <Alert tone="warning" title="Template document" className="mb-8">
        This is a starting template written for the CommerceOS software. The operator of this installation must review it with a qualified lawyer and replace placeholders before accepting real merchants.
      </Alert>
      <article className="prose-content text-[15px] text-fg-muted [&_h1]:mb-2 [&_h1]:font-display [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:text-fg [&_h2]:text-fg">{children}</article>
    </div>
  );
}
