"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";

export function AutoSubmitSelect({ name, label, value, options }: { name: string; label: string; value: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-[0.9em]">
      <span className="opacity-70">{label}</span>
      <select
        name={name}
        defaultValue={value}
        className="sf-input !h-9 !w-auto pr-8"
        onChange={(e) => {
          const u = new URLSearchParams(sp.toString());
          u.set(name, e.target.value);
          u.delete("page");
          router.push(`${pathname}?${u.toString()}`);
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
