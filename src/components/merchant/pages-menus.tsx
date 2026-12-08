"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, Copy, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardFooter } from "@/components/ui/card";
import { Dialog, DialogContent, ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/menu";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Table } from "@/components/ui/misc";
import { useAction } from "@/lib/ui/use-action";
import { createPageAction, updatePageMetaAction, duplicatePageAction, deletePageAction, saveNavigationAction } from "@/server/actions/merchant/site";

export type PageRow = { id: string; title: string; slug: string; type: string; status: "draft" | "live"; showInNav: boolean; seo: { title: string; description: string }; sections: number; needsContent: boolean };

const TYPE_LABEL: Record<string, string> = { home: "Homepage", about: "About", contact: "Contact", faq: "FAQ", policy: "Policy", custom: "Page" };

export function PagesManager({ storeId, pages, canEdit }: { storeId: string; pages: PageRow[]; canEdit: boolean }) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState("blank");
  const [editing, setEditing] = useState<PageRow | null>(null);
  const create = useAction(createPageAction, { silent: true, success: "Page created", onSuccess: () => { setCreating(false); setTitle(""); } });
  const meta = useAction(updatePageMetaAction, { silent: true, success: "Page updated", onSuccess: () => setEditing(null) });
  const dup = useAction(duplicatePageAction, { success: "Page duplicated" });
  const del = useAction(deletePageAction, { success: "Page deleted" });
  const builder = (id: string) => `/merchant/${storeId}/builder?page=${id}`;
  const order = ["home", "about", "contact", "faq", "custom", "policy"];
  const sorted = [...pages].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));

  return (
    <Card>
      <CardHeader
        title="Pages"
        description="Changes are saved to your draft. Publish from the builder or dashboard to make them live."
        action={
          canEdit ? (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus /> Add page
            </Button>
          ) : null
        }
      />
      <Table>
        <thead>
          <tr>
            <th>Page</th>
            <th>Type</th>
            <th>Visibility</th>
            {canEdit ? <th className="w-48 text-right">Actions</th> : null}
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.id}>
              <td>
                <span className="flex items-center gap-2">
                  <FileText className="size-4 text-fg-subtle" aria-hidden />
                  <span className="font-medium">{p.title}</span>
                </span>
                <span className="block pl-6 text-xs text-fg-muted">{p.type === "home" ? "/" : `/pages/${p.slug}`}</span>
                {p.needsContent ? <span className="block pl-6 text-xs text-warning">Needs your content before launch</span> : null}
              </td>
              <td>{TYPE_LABEL[p.type] ?? p.type}</td>
              <td>{p.status === "live" ? <Badge tone="success">Visible</Badge> : <Badge>Hidden</Badge>}</td>
              {canEdit ? (
                <td className="text-right whitespace-nowrap">
                  <Button asChild size="sm" variant="outline">
                    <Link href={builder(p.id)}>Edit content</Link>
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Settings for ${p.title}`} onClick={() => setEditing(p)}>
                    <Pencil />
                  </Button>
                  {p.type !== "home" ? (
                    <>
                      <Button variant="ghost" size="icon" aria-label={`Duplicate ${p.title}`} onClick={() => dup.run(storeId, p.id)}>
                        <Copy />
                      </Button>
                      <ConfirmDialog
                        title={`Delete “${p.title}”?`}
                        description="The page and any menu links to it are removed from your draft. A checkpoint is saved first, so you can restore it from the builder’s history."
                        confirmLabel="Delete"
                        onConfirm={async () => (await del.run(storeId, p.id)).ok}
                        trigger={
                          <Button variant="ghost" size="icon" aria-label={`Delete ${p.title}`}>
                            <Trash2 />
                          </Button>
                        }
                      />
                    </>
                  ) : null}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </Table>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent title="Add a page">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void create.run(storeId, { title, template });
            }}
          >
            {create.error ? <Alert tone="danger">{create.error}</Alert> : null}
            <Field label="Title" htmlFor="pg-title" required>
              <Input id="pg-title" autoFocus maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label="Start from" htmlFor="pg-tpl">
              <Select id="pg-tpl" value={template} onChange={(e) => setTemplate(e.target.value)}>
                <option value="blank">Blank page</option>
                <option value="about">About page</option>
                <option value="faq">FAQ</option>
                <option value="contact">Contact page</option>
                <option value="policy">Policy / text page</option>
              </Select>
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreating(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={create.pending} disabled={!title.trim()}>
                Create
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing ? (
          <DialogContent title={`${editing.title} settings`}>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void meta.run(storeId, editing.id, { title: editing.title, slug: editing.slug, status: editing.status, showInNav: editing.showInNav, seo: editing.seo });
              }}
            >
              {meta.error && !Object.keys(meta.fieldErrors).length ? <Alert tone="danger">{meta.error}</Alert> : null}
              <Field label="Title" htmlFor="pm-title" error={meta.fieldErrors.title}>
                <Input id="pm-title" maxLength={80} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              </Field>
              {editing.type !== "home" ? (
                <Field label="URL" htmlFor="pm-slug" error={meta.fieldErrors.slug} hint={`/pages/${editing.slug || "…"}`}>
                  <Input id="pm-slug" maxLength={60} value={editing.slug} onChange={(e) => setEditing({ ...editing, slug: e.target.value.toLowerCase() })} />
                </Field>
              ) : null}
              {editing.type !== "home" ? <SwitchField label="Visible on your store" description="Hidden pages return 'not found' to customers." checked={editing.status === "live"} onCheckedChange={(c) => setEditing({ ...editing, status: c ? "live" : "draft" })} /> : null}
              <Field label="SEO title" htmlFor="pm-st" hint={`${editing.seo.title.length}/70`}>
                <Input id="pm-st" maxLength={70} value={editing.seo.title} onChange={(e) => setEditing({ ...editing, seo: { ...editing.seo, title: e.target.value } })} />
              </Field>
              <Field label="SEO description" htmlFor="pm-sd" hint={`${editing.seo.description.length}/170`}>
                <Textarea id="pm-sd" maxLength={170} className="min-h-16" value={editing.seo.description} onChange={(e) => setEditing({ ...editing, seo: { ...editing.seo, description: e.target.value } })} />
              </Field>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={meta.pending}>
                  Save
                </Button>
              </div>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </Card>
  );
}

/* ───────── Menus ───────── */

type LinkItem = { id: string; label: string; href: string };
type HeaderItem = LinkItem & { children: LinkItem[] };
type FooterGroup = { id: string; title: string; links: LinkItem[] };
export type NavData = { header: HeaderItem[]; footer: FooterGroup[] };
export type LinkOption = { label: string; href: string; group: string };

const nid = () => `n${Math.random().toString(36).slice(2, 10)}`;
function move<T>(list: T[], i: number, d: -1 | 1) {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const n = [...list];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}

function LinkEditor({ item, options, onChange, onRemove, onUp, onDown }: { item: LinkItem; options: LinkOption[]; onChange: (v: LinkItem) => void; onRemove: () => void; onUp?: () => void; onDown?: () => void }) {
  const known = options.some((o) => o.href === item.href);
  const groups = [...new Set(options.map((o) => o.group))];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input aria-label="Link label" className="w-40" maxLength={60} placeholder="Label" value={item.label} onChange={(e) => onChange({ ...item, label: e.target.value })} />
      <Select
        aria-label="Link destination"
        className="w-48"
        value={known ? item.href : "__custom"}
        onChange={(e) => {
          if (e.target.value === "__custom") return onChange({ ...item, href: "" });
          const opt = options.find((o) => o.href === e.target.value);
          onChange({ ...item, href: e.target.value, label: item.label || opt?.label || "" });
        }}
      >
        {groups.map((g) => (
          <optgroup key={g} label={g}>
            {options
              .filter((o) => o.group === g)
              .map((o) => (
                <option key={o.href} value={o.href}>
                  {o.label}
                </option>
              ))}
          </optgroup>
        ))}
        <option value="__custom">Custom link…</option>
      </Select>
      {!known ? <Input aria-label="Custom link" className="min-w-40 flex-1" maxLength={500} placeholder="https://… or /path" value={item.href} onChange={(e) => onChange({ ...item, href: e.target.value })} /> : null}
      <span className="ml-auto flex">
        {onUp ? (
          <Button type="button" variant="ghost" size="icon" aria-label="Move up" onClick={onUp}>
            <ArrowUp />
          </Button>
        ) : null}
        {onDown ? (
          <Button type="button" variant="ghost" size="icon" aria-label="Move down" onClick={onDown}>
            <ArrowDown />
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="icon" aria-label="Remove link" onClick={onRemove}>
          <Trash2 />
        </Button>
      </span>
    </div>
  );
}

export function MenuEditor({ storeId, initial, options, canEdit }: { storeId: string; initial: NavData; options: LinkOption[]; canEdit: boolean }) {
  const [nav, setNav] = useState<NavData>(initial);
  const [dirty, setDirty] = useState(false);
  const save = useAction(saveNavigationAction, { silent: true, success: "Menus saved to your draft", onSuccess: () => setDirty(false) });
  const update = (n: NavData) => {
    setNav(n);
    setDirty(true);
  };
  const setHeader = (header: HeaderItem[]) => update({ ...nav, header });
  const setFooter = (footer: FooterGroup[]) => update({ ...nav, footer });
  const fields = save.fieldErrors;

  return (
    <Card>
      <CardHeader title="Menus" description="Header and footer navigation. Header items can have one level of dropdown links." />
      <CardBody className="space-y-6">
        {save.error ? <Alert tone="danger">{Object.values(fields)[0] ?? save.error}</Alert> : null}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Header menu</h3>
          {nav.header.map((h, i) => (
            <div key={h.id} className="space-y-2 rounded-lg border border-border p-3">
              <LinkEditor item={h} options={options} onChange={(v) => setHeader(nav.header.map((x, j) => (j === i ? { ...x, ...v } : x)))} onRemove={() => setHeader(nav.header.filter((_, j) => j !== i))} onUp={i > 0 ? () => setHeader(move(nav.header, i, -1)) : undefined} onDown={i < nav.header.length - 1 ? () => setHeader(move(nav.header, i, 1)) : undefined} />
              {h.children.length ? (
                <div className="space-y-2 border-l-2 border-border pl-4">
                  {h.children.map((c, k) => (
                    <LinkEditor key={c.id} item={c} options={options} onChange={(v) => setHeader(nav.header.map((x, j) => (j === i ? { ...x, children: x.children.map((y, m) => (m === k ? v : y)) } : x)))} onRemove={() => setHeader(nav.header.map((x, j) => (j === i ? { ...x, children: x.children.filter((_, m) => m !== k) } : x)))} />
                  ))}
                </div>
              ) : null}
              {h.children.length < 12 ? (
                <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setHeader(nav.header.map((x, j) => (j === i ? { ...x, children: [...x.children, { id: nid(), label: "", href: "/shop" }] } : x)))}>
                  + Add dropdown link
                </Button>
              ) : null}
            </div>
          ))}
          {nav.header.length < 12 ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setHeader([...nav.header, { id: nid(), label: "", href: "/shop", children: [] }])}>
              <Plus /> Add menu item
            </Button>
          ) : null}
        </section>
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Footer columns</h3>
          {nav.footer.map((g, i) => (
            <div key={g.id} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex gap-2">
                <Input aria-label="Column title" maxLength={40} placeholder="Column title" value={g.title} onChange={(e) => setFooter(nav.footer.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <Button type="button" variant="ghost" size="icon" aria-label="Remove column" onClick={() => setFooter(nav.footer.filter((_, j) => j !== i))}>
                  <Trash2 />
                </Button>
              </div>
              {g.links.map((l, k) => (
                <LinkEditor key={l.id} item={l} options={options} onChange={(v) => setFooter(nav.footer.map((x, j) => (j === i ? { ...x, links: x.links.map((y, m) => (m === k ? v : y)) } : x)))} onRemove={() => setFooter(nav.footer.map((x, j) => (j === i ? { ...x, links: x.links.filter((_, m) => m !== k) } : x)))} onUp={k > 0 ? () => setFooter(nav.footer.map((x, j) => (j === i ? { ...x, links: move(x.links, k, -1) } : x))) : undefined} onDown={k < g.links.length - 1 ? () => setFooter(nav.footer.map((x, j) => (j === i ? { ...x, links: move(x.links, k, 1) } : x))) : undefined} />
              ))}
              {g.links.length < 10 ? (
                <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setFooter(nav.footer.map((x, j) => (j === i ? { ...x, links: [...x.links, { id: nid(), label: "", href: "/shop" }] } : x)))}>
                  + Add link
                </Button>
              ) : null}
            </div>
          ))}
          {nav.footer.length < 4 ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setFooter([...nav.footer, { id: nid(), title: "", links: [] }])}>
              <Plus /> Add column
            </Button>
          ) : null}
        </section>
      </CardBody>
      {canEdit ? (
        <CardFooter className="flex items-center justify-end gap-3">
          {dirty ? <span className="mr-auto text-sm text-fg-muted">Unsaved changes</span> : null}
          <Button loading={save.pending} disabled={!dirty} onClick={() => save.run(storeId, nav)}>
            Save menus
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}
