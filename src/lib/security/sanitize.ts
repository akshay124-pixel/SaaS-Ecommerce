import sanitizeHtml from "sanitize-html";
import { isSafeHref } from "./url";

/**
 * Rich text from merchants (product descriptions, rich-text sections, pages) is stored
 * sanitized. Only basic formatting tags are allowed: no scripts, styles, iframes, event
 * handlers or arbitrary attributes.
 */
export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li", "h2", "h3", "h4", "blockquote", "hr"],
    allowedAttributes: { a: ["href", "target", "rel"] },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href && isSafeHref(attribs.href) ? attribs.href : "#";
        const external = /^https?:/i.test(href);
        const out: Record<string, string> = external
          ? { href, target: "_blank", rel: "noopener noreferrer nofollow" }
          : { href };
        return { tagName, attribs: out };
      },
    },
  }).slice(0, 50_000);
}

/** Converts plain text (with blank-line paragraphs) to safe HTML. */
export function textToHtml(text: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return text
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

export function stripHtml(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
}
