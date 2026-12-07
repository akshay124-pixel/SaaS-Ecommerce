import { Logo } from "@/components/platform/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,520px)]">
      <div className="relative hidden overflow-hidden bg-brand lg:block">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(70%_60%_at_20%_10%,rgb(255_255_255/0.18),transparent),radial-gradient(60%_60%_at_90%_100%,rgb(0_0_0/0.25),transparent)]" />
        <div className="relative flex h-full flex-col justify-between p-12 text-brand-fg">
          <Logo className="text-brand-fg [&_rect]:fill-white/15" />
          <div className="max-w-md">
            <p className="font-display text-3xl leading-tight font-semibold text-balance">Build your store, sell with cash on delivery, and manage it all from one dashboard.</p>
            <ul className="mt-8 space-y-3 text-brand-fg/85">
              <li>• Visual builder with three distinct themes</li>
              <li>• Products, inventory, orders and customers in one place</li>
              <li>• Your data is isolated and always yours</li>
            </ul>
          </div>
          <p className="text-sm text-brand-fg/70">© {new Date().getFullYear()} CommerceOS</p>
        </div>
      </div>
      <main className="flex flex-col px-6 py-10 sm:px-12">
        <div className="lg:hidden">
          <Logo />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
