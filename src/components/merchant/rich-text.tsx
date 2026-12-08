"use client";

import { useEffect, useRef } from "react";
import { Bold, Heading2, Italic, Link as LinkIcon, List, ListOrdered, Quote, Underline, Unlink } from "lucide-react";
import { cn } from "@/lib/ui/cn";

/**
 * Lightweight rich-text editor (contentEditable). Output is limited to the same tags the server
 * sanitizer allows (p, strong, em, u, a, ul/ol/li, h2/h3, blockquote) and is ALWAYS sanitized
 * again on the server before it is stored, so this is a convenience, not a security boundary.
 */
const TOOLS = [
  { cmd: "bold", icon: Bold, label: "Bold" },
  { cmd: "italic", icon: Italic, label: "Italic" },
  { cmd: "underline", icon: Underline, label: "Underline" },
  { cmd: "formatBlock:h2", icon: Heading2, label: "Heading" },
  { cmd: "insertUnorderedList", icon: List, label: "Bulleted list" },
  { cmd: "insertOrderedList", icon: ListOrdered, label: "Numbered list" },
  { cmd: "formatBlock:blockquote", icon: Quote, label: "Quote" },
  { cmd: "createLink", icon: LinkIcon, label: "Add link" },
  { cmd: "unlink", icon: Unlink, label: "Remove link" },
] as const;

export function RichTextEditor({ value, onChange, id, placeholder, minHeight = 160, ariaLabel }: { value: string; onChange: (html: string) => void; id?: string; placeholder?: string; minHeight?: number; ariaLabel?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string>("");

  // Only push external value changes into the DOM (never while typing, to keep the caret).
  useEffect(() => {
    const el = ref.current;
    if (el && value !== last.current) {
      el.innerHTML = value || "";
      last.current = value;
    }
  }, [value]);

  const emit = () => {
    const html = ref.current?.innerHTML ?? "";
    const clean = html === "<br>" || html === "<p><br></p>" ? "" : html;
    last.current = clean;
    onChange(clean);
  };

  const exec = (cmd: string) => {
    ref.current?.focus();
    if (cmd === "createLink") {
      const url = window.prompt("Link address (https://…, mailto:… or /pages/…)");
      if (!url) return;
      if (!/^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(url.trim())) return window.alert("Please enter a full https:// link, an email (mailto:) or a page path starting with /");
      document.execCommand("createLink", false, url.trim());
    } else if (cmd.startsWith("formatBlock:")) {
      const tag = cmd.split(":")[1];
      const current = document.queryCommandValue("formatBlock").toLowerCase();
      document.execCommand("formatBlock", false, current === tag ? "p" : tag);
    } else document.execCommand(cmd);
    emit();
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border-strong bg-surface focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-0.5 border-b border-border bg-surface-2/60 p-1">
        {TOOLS.map((t) => (
          <button key={t.cmd} type="button" title={t.label} aria-label={t.label} onMouseDown={(e) => e.preventDefault()} onClick={() => exec(t.cmd)} className="grid size-7 place-items-center rounded text-fg-muted hover:bg-surface hover:text-fg">
            <t.icon className="size-4" />
          </button>
        ))}
      </div>
      <div
        ref={ref}
        id={id}
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={emit}
        onPaste={(e) => {
          // Paste as plain text: avoids importing foreign styles/markup.
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
        className={cn("prose-content max-w-none px-3 py-2 text-sm outline-none empty:before:text-fg-subtle empty:before:content-[attr(data-placeholder)] [&_a]:text-brand [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_h2]:text-base [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5")}
        style={{ minHeight }}
      />
    </div>
  );
}
