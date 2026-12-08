"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Ellipsis, Eye, EyeOff, GripVertical, History, Link2, Monitor, Plus, Redo2, RotateCcw, Smartphone, Tablet, Trash2, Undo2, PanelTop, PanelBottom, Save } from "lucide-react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import { addableSections, getSection, STYLE_FIELDS } from "@/features/builder/sections";
import { makeSection, newId, type SiteContent, type SitePage, type SectionInstance } from "@/features/builder/site-schema";
import { FONT_IDS, FONT_LABELS, resolveThemeSettings, type ThemeSettings } from "@/features/themes/settings";
import type { FieldDef } from "@/features/builder/fields";
import { cn } from "@/lib/ui/cn";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { ChecklistItem } from "@/server/services/readiness.service";
import { StoreSetup } from "./store-setup";
import { Dialog, DialogContent, ConfirmDialog } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger, Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/menu";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PublishButton } from "@/components/merchant/publish";
import { Fields, type PickerData } from "./fields";
import { saveDraftAction, previewTokenAction, listHistoryAction, restoreIntoDraftAction, createCheckpointAction, rollbackAction } from "@/server/actions/merchant/site";

type Selection = { kind: "section"; id: string } | { kind: "global"; which: "header" | "footer" } | null;
type HistoryData = { checkpoints: { id: string; label: string; createdAt: string }[]; versions: { id: string; version: number; note: string; createdAt: string; restoredFrom?: number | null; live: boolean }[] };

export type BuilderProps = {
  storeId: string;
  storeSlug: string;
  storeName: string;
  initial: SiteContent;
  revision: number;
  lastPublishedRevision: number | null;
  firstPublish: boolean;
  readyToPublish: boolean;
  setupItems: ChecklistItem[];
  canPublish: boolean;
  themeName: string;
  themeDefaults: ThemeSettings;
  initialPageId: string | null;
  picker: Omit<PickerData, "storeId">;
  allowedSectionTypes: string[];
};

/* Theme settings exposed in the builder. Keys are dotted paths into ThemeSettings. */
const opts = (vals: string[], label?: (v: string) => string) => vals.map((v) => ({ value: v, label: label ? label(v) : v[0].toUpperCase() + v.slice(1) }));
const THEME_FIELDS: FieldDef[] = [
  { kind: "heading", label: "Colours" },
  { kind: "color", key: "colors.primary", label: "Primary (buttons, links)" },
  { kind: "color", key: "colors.secondary", label: "Secondary / accent" },
  { kind: "color", key: "colors.background", label: "Page background" },
  { kind: "color", key: "colors.surface", label: "Cards & panels" },
  { kind: "color", key: "colors.text", label: "Text" },
  { kind: "color", key: "colors.muted", label: "Muted text" },
  { kind: "color", key: "colors.border", label: "Borders" },
  { kind: "color", key: "colors.sale", label: "Sale price & badges" },
  { kind: "heading", label: "Typography" },
  { kind: "select", key: "typography.headingFont", label: "Heading font", options: FONT_IDS.map((f) => ({ value: f, label: FONT_LABELS[f] })) },
  { kind: "select", key: "typography.bodyFont", label: "Body font", options: FONT_IDS.map((f) => ({ value: f, label: FONT_LABELS[f] })) },
  { kind: "segmented", key: "typography.scale", label: "Text size", options: opts(["sm", "md", "lg"], (v) => v.toUpperCase()) },
  { kind: "segmented", key: "typography.headingWeight", label: "Heading weight", options: opts(["400", "500", "600", "700", "800"], (v) => v) },
  { kind: "segmented", key: "typography.headingCase", label: "Heading case", options: [{ value: "normal", label: "Normal" }, { value: "uppercase", label: "UPPER" }] },
  { kind: "segmented", key: "typography.letterSpacing", label: "Letter spacing", options: opts(["tight", "normal", "wide"]) },
  { kind: "heading", label: "Buttons & shape" },
  { kind: "segmented", key: "buttons.style", label: "Button style", options: opts(["solid", "outline", "soft"]) },
  { kind: "segmented", key: "buttons.shape", label: "Button shape", options: opts(["square", "rounded", "pill"]) },
  { kind: "toggle", key: "buttons.uppercase", label: "Uppercase buttons" },
  { kind: "segmented", key: "radius", label: "Corner radius", options: opts(["none", "sm", "md", "lg"], (v) => (v === "none" ? "None" : v.toUpperCase())) },
  { kind: "segmented", key: "containerWidth", label: "Page width", options: opts(["narrow", "default", "wide"]) },
  { kind: "heading", label: "Header" },
  { kind: "segmented", key: "header.layout", label: "Header layout", options: opts(["classic", "centered", "search"]) },
  { kind: "toggle", key: "header.sticky", label: "Sticky header" },
  { kind: "toggle", key: "header.transparentOnHero", label: "Transparent over hero" },
  { kind: "heading", label: "Product cards & grid" },
  { kind: "select", key: "productCard.layout", label: "Card style", options: opts(["standard", "minimal", "overlay", "compact"]) },
  { kind: "segmented", key: "productCard.imageRatio", label: "Image shape", options: opts(["square", "portrait", "landscape"]) },
  { kind: "toggle", key: "productCard.showRating", label: "Show rating" },
  { kind: "toggle", key: "productCard.showDiscountBadge", label: "Show discount badge" },
  { kind: "toggle", key: "productCard.hoverSecondImage", label: "Second image on hover" },
  { kind: "toggle", key: "productCard.showVendor", label: "Show brand" },
  { kind: "segmented", key: "grid.columnsDesktop", label: "Columns on desktop", options: opts(["2", "3", "4", "5"], (v) => v) },
  { kind: "segmented", key: "grid.columnsMobile", label: "Columns on mobile", options: opts(["1", "2"], (v) => v) },
  { kind: "segmented", key: "grid.density", label: "Grid spacing", options: opts(["comfortable", "compact"]) },
  { kind: "heading", label: "Product page" },
  { kind: "segmented", key: "productPage.galleryLayout", label: "Gallery", options: opts(["thumbnails", "stacked"]) },
  { kind: "toggle", key: "productPage.stickyAddToCart", label: "Sticky add-to-cart on mobile" },
  { kind: "toggle", key: "productPage.showRelated", label: "Show related products" },
  { kind: "heading", label: "Motion" },
  { kind: "segmented", key: "animation", label: "Animations", options: opts(["none", "subtle", "expressive"]) },
];

/** Keeps only values that differ from the theme defaults, so theme updates still flow through. */
function diff(value: unknown, base: unknown): unknown {
  if (value && typeof value === "object" && !Array.isArray(value) && base && typeof base === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const d = diff(v, (base as Record<string, unknown>)[k]);
      if (d !== undefined) out[k] = d;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return value === base ? undefined : value;
}

/** Grid column values are numbers in the schema but segmented controls produce strings. */
function coerceTheme(t: ThemeSettings): ThemeSettings {
  return { ...t, grid: { ...t.grid, columnsDesktop: Number(t.grid.columnsDesktop) as ThemeSettings["grid"]["columnsDesktop"], columnsMobile: Number(t.grid.columnsMobile) as ThemeSettings["grid"]["columnsMobile"] } };
}

/** Wall clock for coalescing undo steps (only called from event handlers). */
const clock = () => Date.now();

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const anchorFor = (s: Selection) => (s?.kind === "section" ? `section-${s.id}` : undefined);

export function Builder(p: BuilderProps) {
  const router = useRouter();
  const [site, setSite] = useState<SiteContent>(p.initial);
  const [revision, setRevision] = useState(p.revision);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [pageId, setPageId] = useState(p.initialPageId ?? p.initial.pages.find((x) => x.type === "home")?.id ?? p.initial.pages[0]?.id);
  const [sel, setSel] = useState<Selection>(null);
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  // Undo/redo: snapshots of site content. Rapid edits (typing) within 800ms coalesce into one step.
  const [past, setPast] = useState<SiteContent[]>([]);
  const [future, setFuture] = useState<SiteContent[]>([]);
  const lastPush = useRef(0);
  const [frameKey, setFrameKey] = useState(0);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [sectionSearch, setSectionSearch] = useState("");
  const [panel, setPanel] = useState<"structure" | "preview" | "settings">(p.firstPublish && !p.initialPageId ? "settings" : "structure");
  const [history, setHistory] = useState<HistoryData | null>(null);
  // Latest values for the debounced save (synced after each render, read only in callbacks).
  const siteRef = useRef(site);
  const revRef = useRef(revision);
  const saveInFlight = useRef(false);
  const selectionRef = useRef(sel);
  useEffect(() => { selectionRef.current = sel; }, [sel]);
  useEffect(() => {
    siteRef.current = site;
    revRef.current = revision;
  }, [site, revision]);
  const theme = useMemo(() => resolveThemeSettings(p.themeDefaults, site.themeSettings), [p.themeDefaults, site.themeSettings]);
  const picker: PickerData = useMemo(() => ({ storeId: p.storeId, ...p.picker }), [p.storeId, p.picker]);

  const page = site.pages.find((x) => x.id === pageId) ?? site.pages[0];
  const pagePath = page?.type === "home" ? "" : `/pages/${page?.slug}`;

  /* Preview iframe: a signed draft-preview cookie scoped to this store; reloaded when the page changes. */
  useEffect(() => {
    let live = true;
    void previewTokenAction(p.storeId).then((r) => {
      if (!live) return;
      if (!r.ok) return setError(r.error.message);
      setPreviewSrc(`/api/preview?store=${p.storeId}&t=${encodeURIComponent(r.data)}&path=${encodeURIComponent(pagePath)}`);
      setFrameKey((k) => k + 1);
    });
    return () => {
      live = false;
    };
  }, [p.storeId, pagePath]);

  /* Save (debounced autosave + explicit). Optimistic revision; a conflict stops autosave. */
  const save = useCallback(async () => {
    if (conflict || saveInFlight.current) return false;
    const snapshot = siteRef.current;
    saveInFlight.current = true;
    setSaving(true);
    try {
      const r = await saveDraftAction(p.storeId, { revision: revRef.current, site: snapshot });
      if (!r.ok) {
        if (r.error.code === "CONFLICT") setConflict(true);
        setError(r.error.fields ? `${r.error.message}: ${Object.values(r.error.fields)[0]}` : r.error.message);
        return false;
      }
      setError(null);
      revRef.current = r.data.revision;
      setRevision(r.data.revision);
      const latest = siteRef.current === snapshot;
      setDirty(!latest);
      const anchor = anchorFor(selectionRef.current);
      setPreviewSrc((src) => src && src.split("#")[0] + (anchor ? `#${anchor}` : ""));
      setFrameKey((k) => k + 1);
      return latest;
    } catch {
      setError("Your draft could not be saved. Check your connection and try Save again.");
      return false;
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }, [p.storeId, conflict]);

  useEffect(() => {
    if (!dirty || conflict) return;
    const t = setTimeout(() => { void save(); }, 1200);
    return () => clearTimeout(t);
  }, [site, dirty, conflict, revision, save]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const update = (fn: (s: SiteContent) => SiteContent) => {
    const now = clock();
    if (now - lastPush.current > 800) setPast((h) => [...h.slice(-49), site]);
    lastPush.current = now;
    setFuture([]);
    setSite((s) => fn(s));
    setDirty(true);
  };
  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [site, ...f].slice(0, 50));
    setSite(past[past.length - 1]);
    setPast((h) => h.slice(0, -1));
    lastPush.current = 0;
    setDirty(true);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((h) => [...h, site].slice(-50));
    setSite(future[0]);
    setFuture((f) => f.slice(1));
    lastPush.current = 0;
    setDirty(true);
  };
  const undoRef = useRef({ undo, redo });
  useEffect(() => {
    undoRef.current = { undo, redo };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      // Leave text fields their own native undo.
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" && e.key.toLowerCase() !== "y") return;
      e.preventDefault();
      if (e.key.toLowerCase() === "y" || e.shiftKey) undoRef.current.redo();
      else undoRef.current.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    updateSections((l) => arrayMove(l, l.findIndex((x) => x.id === e.active.id), l.findIndex((x) => x.id === e.over!.id)));
  };
  const updatePage = (fn: (pg: SitePage) => SitePage) => update((s) => ({ ...s, pages: s.pages.map((x) => (x.id === page.id ? fn(x) : x)) }));
  const updateSections = (fn: (list: SectionInstance[]) => SectionInstance[]) => updatePage((pg) => ({ ...pg, sections: fn(pg.sections) }));

  const selected = sel?.kind === "section" ? page?.sections.find((s) => s.id === sel.id) : null;
  const selectedDef = selected ? getSection(selected.type) : sel?.kind === "global" ? getSection(sel.which) : null;

  const addable = addableSections().filter((d) => p.allowedSectionTypes.includes(d.type));
  const matchingSections = addable.filter((d) => `${d.name} ${d.description} ${d.category}`.toLowerCase().includes(sectionSearch.trim().toLowerCase()));
  const counts = new Map<string, number>();
  page?.sections.forEach((s) => counts.set(s.type, (counts.get(s.type) ?? 0) + 1));

  const scrollPreview = (s: Selection) => {
    setSel(s);
    setPanel("settings");
    const a = anchorFor(s);
    const frame = document.getElementById("builder-preview") as HTMLIFrameElement | null;
    try {
      const el = a ? frame?.contentDocument?.getElementById(a) : null;
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch {
      /* cross-origin frame: ignore */
    }
  };

  const openHistory = async () => {
    const r = await listHistoryAction(p.storeId);
    if (r.ok) setHistory(r.data as HistoryData);
    else toast.error(r.error.message);
  };

  const restore = async (kind: "checkpoint" | "version", id: string) => {
    if (dirty && !(await save())) return false;
    const r = await restoreIntoDraftAction(p.storeId, kind, id);
    if (!r.ok) return toast.error(r.error.message);
    toast.success("Restored into your draft");
    window.location.reload();
  };

  const sharePreview = async () => {
    const r = await previewTokenAction(p.storeId);
    if (!r.ok) return toast.error(r.error.message);
    const url = `${window.location.origin}/api/preview?store=${p.storeId}&t=${encodeURIComponent(r.data)}`;
    await navigator.clipboard.writeText(url).catch(() => undefined);
    toast.success("Preview link copied. It works for 24 hours and shows your unpublished draft.");
  };

  const unpublished = revision !== p.lastPublishedRevision;
  const guardNavigation = (event: { preventDefault(): void }) => {
    if (dirty && !window.confirm("Your latest changes are still unsaved. Leave this page?")) event.preventDefault();
  };
  const editHome = () => {
    const home = site.pages.find((item) => item.type === "home");
    if (!home) return;
    setPageId(home.id);
    const first = home.sections.find((s) => s.enabled && getSection(s.type)?.category === "Hero") ?? home.sections.find((s) => s.enabled);
    scrollPreview(first ? { kind: "section", id: first.id } : { kind: "global", which: "header" });
  };

  return (
    <div className="flex h-dvh flex-col bg-surface-2">
      {/* Top bar */}
      <header className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border bg-surface px-2 py-1.5 lg:min-h-14 lg:gap-2 lg:px-3">
        <Button asChild variant="ghost" size="sm">
          <Link aria-label="Dashboard" href={`/merchant/${p.storeId}`} onNavigate={guardNavigation}>
            <ArrowLeft /> <span className="hidden sm:inline">Dashboard</span>
          </Link>
        </Button>
        <span className="hidden truncate text-sm font-semibold md:inline">{p.storeName}</span>
        <Select aria-label="Page being edited" className="h-9 w-32 lg:ml-2 lg:w-44" value={page?.id} onChange={(e) => { setPageId(e.target.value); setSel(null); setPanel("structure"); }}>
          {site.pages.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
              {x.status === "draft" ? " (hidden)" : ""}
            </option>
          ))}
        </Select>
        <div className="mx-auto hidden gap-1 rounded-lg bg-surface-2 p-1 lg:flex" role="radiogroup" aria-label="Preview size">
          {(["desktop", "tablet", "mobile"] as const).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={device === d} aria-label={`${d[0].toUpperCase()}${d.slice(1)} preview`} onClick={() => setDevice(d)} className={cn("rounded-md p-1.5", device === d ? "bg-surface shadow-card" : "text-fg-muted")}>
              {d === "desktop" ? <Monitor className="size-4" /> : d === "tablet" ? <Tablet className="size-4" /> : <Smartphone className="size-4" />}
            </button>
          ))}
        </div>
        <span className="order-last w-full px-1 text-xs text-fg-muted lg:order-none lg:ml-auto lg:w-auto" aria-live="polite">
          {conflict ? "Not saved" : saving ? "Saving…" : dirty ? "Unsaved changes" : unpublished ? "Draft saved · not published" : "Published"}
        </span>
        <Menu>
          <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Editor actions" className="ml-auto lg:hidden"><Ellipsis /></Button></MenuTrigger>
          <MenuContent>
            <MenuItem disabled={!past.length || conflict} onSelect={undo}><Undo2 /> Undo</MenuItem>
            <MenuItem disabled={!future.length || conflict} onSelect={redo}><Redo2 /> Redo</MenuItem>
            <MenuItem disabled={!dirty || saving || conflict} onSelect={() => void save()}><Save /> Save draft</MenuItem>
            <MenuItem onSelect={sharePreview}><Link2 /> Copy preview link</MenuItem>
            <MenuItem onSelect={openHistory}><History /> Version history</MenuItem>
          </MenuContent>
        </Menu>
        <div className="hidden items-center gap-1 lg:flex">
          <Button variant="ghost" size="icon" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!past.length || conflict} onClick={undo}>
            <Undo2 />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!future.length || conflict} onClick={redo}>
            <Redo2 />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Copy shareable preview link" onClick={sharePreview}>
            <Link2 />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Version history" onClick={openHistory}>
            <History />
          </Button>
          <Button variant="outline" size="sm" loading={saving} disabled={!dirty || conflict} onClick={() => void save()}>
            <Save /> Save
          </Button>
        </div>
        {p.canPublish ? <PublishButton storeId={p.storeId} size="sm" firstPublish={p.firstPublish} hasChanges={unpublished} disabled={dirty || saving || conflict || (p.firstPublish && !p.readyToPublish)} /> : null}
      </header>
      {error ? (
        <div className="border-b border-border bg-surface px-3 py-2">
          <Alert tone="danger">
            {error}{" "}
            {conflict ? (
              <button type="button" className="font-medium underline" onClick={() => window.location.reload()}>
                Reload the latest version
              </button>
            ) : null}
          </Alert>
        </div>
      ) : null}
      <nav aria-label="Builder panels" className="grid shrink-0 grid-cols-3 border-b border-border bg-surface lg:hidden">
        {(["structure", "preview", "settings"] as const).map((key) => (
          <button type="button" key={key} aria-pressed={panel === key} onClick={() => setPanel(key)} className={cn("border-b-2 py-2.5 text-sm font-medium", panel === key ? "border-brand text-brand" : "border-transparent text-fg-muted")}>
            {key === "structure" ? "Design" : key === "preview" ? "Preview" : sel ? "Edit section" : "Setup"}
          </button>
        ))}
      </nav>

      <div className="flex min-h-0 flex-1">
        {/* Left: structure */}
        <aside className={cn("w-full shrink-0 flex-col border-r border-border bg-surface lg:flex lg:w-64 xl:w-72", panel === "structure" ? "flex" : "hidden")} aria-label="Page structure">
          <Tabs defaultValue="sections" className="flex min-h-0 flex-1 flex-col">
            <TabsList className="m-3 grid grid-cols-2">
              <TabsTrigger value="sections">Sections</TabsTrigger>
              <TabsTrigger value="theme">Theme</TabsTrigger>
            </TabsList>
            <TabsContent value="sections" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
              <button type="button" onClick={() => scrollPreview({ kind: "global", which: "header" })} className={cn("mb-2 flex w-full items-center gap-2 rounded-md border px-2 py-2 text-left text-sm", sel?.kind === "global" && sel.which === "header" ? "border-brand bg-brand-soft" : "border-border hover:bg-surface-2")}>
                <PanelTop className="size-4 text-fg-subtle" aria-hidden /> Header
              </button>
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={page?.sections.map((x) => x.id) ?? []} strategy={verticalListSortingStrategy}>
                  <ol className="space-y-1">
                    {page?.sections.map((s, i) => (
                      <SectionRow
                        key={s.id}
                        section={s}
                        active={sel?.kind === "section" && sel.id === s.id}
                        first={i === 0}
                        last={i === page.sections.length - 1}
                        onSelect={() => scrollPreview({ kind: "section", id: s.id })}
                        onToggle={() => updateSections((l) => l.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x)))}
                        onMove={(d) => updateSections((l) => move(l, i, d))}
                      />
                    ))}
                  </ol>
                </SortableContext>
              </DndContext>
              {!page?.sections.length ? <p className="py-4 text-center text-sm text-fg-muted">This page has no sections yet.</p> : null}
              <Button variant="outline" size="sm" className="mt-2 w-full" onClick={() => { setSectionSearch(""); setAdding(true); }} disabled={(page?.sections.length ?? 0) >= 40}>
                <Plus /> Add section
              </Button>
              <button type="button" onClick={() => scrollPreview({ kind: "global", which: "footer" })} className={cn("mt-2 flex w-full items-center gap-2 rounded-md border px-2 py-2 text-left text-sm", sel?.kind === "global" && sel.which === "footer" ? "border-brand bg-brand-soft" : "border-border hover:bg-surface-2")}>
                <PanelBottom className="size-4 text-fg-subtle" aria-hidden /> Footer
              </button>
              <p className="mt-4 text-xs text-fg-subtle">
                Menus, page titles and URLs are edited under <Link className="underline" onNavigate={guardNavigation} href={`/merchant/${p.storeId}/pages`}>Pages &amp; menus</Link>.
              </p>
            </TabsContent>
            <TabsContent value="theme" className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-4">
              <p className="text-xs text-fg-muted">
                Theme: <span className="font-medium text-fg">{p.themeName}</span> · <Link className="underline" onNavigate={guardNavigation} href={`/merchant/${p.storeId}/themes`}>Change theme</Link>
              </p>
              <Fields
                fields={THEME_FIELDS}
                data={picker}
                value={theme as unknown as Record<string, unknown>}
                onChange={(v) => {
                  const t = coerceTheme(v as unknown as ThemeSettings);
                  update((s) => ({ ...s, themeSettings: (diff(t, p.themeDefaults) as Record<string, unknown>) ?? {} }));
                }}
              />
              <ConfirmDialog
                title="Reset theme settings?"
                description="Colours, fonts and layout options return to the theme's defaults. Your sections and content are kept."
                confirmLabel="Reset"
                onConfirm={() => {
                  update((s) => ({ ...s, themeSettings: {} }));
                  return true;
                }}
                trigger={
                  <Button variant="ghost" size="sm">
                    <RotateCcw /> Reset to theme defaults
                  </Button>
                }
              />
            </TabsContent>
          </Tabs>
        </aside>

        {/* Center: live preview of the saved draft */}
        <main className={cn("min-w-0 flex-1 items-stretch justify-center overflow-auto p-2 lg:flex lg:p-4", panel === "preview" ? "flex" : "hidden")}>
          {previewSrc ? (
            <iframe
              id="builder-preview"
              key={frameKey}
              title="Store preview"
              src={previewSrc}
              className={cn("h-full max-w-full rounded-lg border border-border bg-white shadow-card transition-[width]", device === "mobile" ? "w-[390px]" : device === "tablet" ? "w-[820px]" : "w-full")}
            />
          ) : (
            <div className="grid flex-1 place-items-center text-sm text-fg-muted">Loading preview…</div>
          )}
        </main>

        {/* Right: inspector */}
        <aside className={cn("w-full shrink-0 overflow-y-auto border-l border-border bg-surface lg:block lg:w-72 xl:w-80", panel === "settings" ? "block" : "hidden")} aria-label="Section settings">
          {selectedDef && (selected || sel?.kind === "global") ? (
            <div className="space-y-4 p-4">
              <button type="button" onClick={() => setSel(null)} className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"><ArrowLeft className="size-3.5" /> Store setup</button>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{selectedDef.name}</h2>
                  <p className="text-xs text-fg-muted">{selectedDef.description}</p>
                </div>
                {selected ? (
                  <span className="flex">
                    <IconBtn
                      label="Duplicate section"
                      disabled={page.sections.length >= 40 || (!!selectedDef.maxPerPage && (counts.get(selected.type) ?? 0) >= selectedDef.maxPerPage)}
                      onClick={() => {
                        const copy = { ...structuredClone(selected), id: newId() };
                        updateSections((l) => {
                          const i = l.findIndex((x) => x.id === selected.id);
                          return [...l.slice(0, i + 1), copy, ...l.slice(i + 1)];
                        });
                        setSel({ kind: "section", id: copy.id });
                      }}
                    >
                      <Copy />
                    </IconBtn>
                    <ConfirmDialog
                      title={`Remove ${selectedDef.name}?`}
                      description="The section is removed from this page's draft. You can restore it from version history."
                      confirmLabel="Remove"
                      onConfirm={() => {
                        updateSections((l) => l.filter((x) => x.id !== selected.id));
                        setSel(null);
                        return true;
                      }}
                      trigger={
                        <Button variant="ghost" size="icon" className="size-8" aria-label="Remove section">
                          <Trash2 />
                        </Button>
                      }
                    />
                  </span>
                ) : null}
              </div>
              <Fields
                fields={selectedDef.fields}
                data={picker}
                value={(selected ? selected.settings : (site.globals[sel!.kind === "global" ? sel!.which : "header"] as Record<string, unknown>)) ?? {}}
                onChange={(v) => {
                  if (selected) updateSections((l) => l.map((x) => (x.id === selected.id ? { ...x, settings: v } : x)));
                  else if (sel?.kind === "global") update((s) => ({ ...s, globals: { ...s.globals, [sel.which]: v } }));
                }}
              />
              {selected && "style" in (selected.settings ?? {}) ? (
                <details className="rounded-md border border-border">
                  <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Style &amp; spacing</summary>
                  <div className="space-y-3 border-t border-border p-3">
                    <Fields fields={STYLE_FIELDS} data={picker} value={selected.settings} onChange={(v) => updateSections((l) => l.map((x) => (x.id === selected.id ? { ...x, settings: v } : x)))} />
                  </div>
                </details>
              ) : null}
            </div>
          ) : (
            <StoreSetup storeId={p.storeId} items={p.setupItems} onEditHome={editHome} onNavigate={guardNavigation} />
          )}
        </aside>
      </div>

      {/* Add section */}
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent title="Add a section" wide>
          <Input type="search" aria-label="Search sections" placeholder="Search sections, e.g. banner or FAQ" value={sectionSearch} onChange={(e) => setSectionSearch(e.target.value)} />
          <div className="max-h-[60vh] space-y-4 overflow-y-auto">
            {!matchingSections.length && <p className="py-4 text-sm text-fg-muted">No matching sections. Try another search.</p>}
            {[...new Set(matchingSections.map((d) => d.category))].map((cat) => (
              <section key={cat}>
                <h3 className="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">{cat}</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {matchingSections
                    .filter((d) => d.category === cat)
                    .map((d) => {
                      const full = !!d.maxPerPage && (counts.get(d.type) ?? 0) >= d.maxPerPage;
                      return (
                        <button
                          key={d.type}
                          type="button"
                          disabled={full}
                          onClick={() => {
                            const s = makeSection(d.type);
                            const at = sel?.kind === "section" ? page.sections.findIndex((x) => x.id === sel.id) + 1 : page.sections.length;
                            updateSections((l) => [...l.slice(0, at), s, ...l.slice(at)]);
                            setSel({ kind: "section", id: s.id });
                            setPanel("settings");
                            setAdding(false);
                          }}
                          className="rounded-lg border border-border p-3 text-left hover:border-brand disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <span className="block text-sm font-medium">{d.name}</span>
                          <span className="block text-xs text-fg-muted">{full ? `Limit of ${d.maxPerPage} per page reached` : d.description}</span>
                        </button>
                      );
                    })}
                </div>
              </section>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* History */}
      <Dialog open={!!history} onOpenChange={(o) => !o && setHistory(null)}>
        {history ? (
          <DialogContent title="Version history" description="Restoring copies an earlier design into your draft. Your live store changes only when you publish, or when you roll back a published version." wide>
            <div className="max-h-[60vh] space-y-5 overflow-y-auto">
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Published versions</h3>
                </div>
                {history.versions.length ? (
                  <ul className="divide-y divide-border rounded-md border border-border">
                    {history.versions.map((v) => (
                      <li key={v.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                        <span className="flex-1">
                          Version {v.version} {v.live ? <Badge tone="success">Live</Badge> : null}
                          <span className="block text-xs text-fg-muted">
                            {when(v.createdAt)}
                            {v.note ? ` · ${v.note}` : ""}
                            {v.restoredFrom ? ` · rollback to v${v.restoredFrom}` : ""}
                          </span>
                        </span>
                        <Button size="sm" variant="ghost" onClick={() => restore("version", v.id)}>
                          Edit from this
                        </Button>
                        {p.canPublish && !v.live ? (
                          <ConfirmDialog
                            title={`Roll back to version ${v.version}?`}
                            description="Customers immediately see this version. Your draft is not changed."
                            confirmLabel="Roll back"
                            onConfirm={async () => {
                              const r = await rollbackAction(p.storeId, v.version);
                              if (!r.ok) {
                                toast.error(r.error.message);
                                return false;
                              }
                              toast.success(`Version ${v.version} is live again`);
                              setHistory(null);
                              router.refresh();
                              return true;
                            }}
                            trigger={
                              <Button size="sm" variant="outline">
                                Roll back
                              </Button>
                            }
                          />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-fg-muted">Nothing published yet.</p>
                )}
              </section>
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Saved checkpoints</h3>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      if (dirty && !(await save())) return;
                      const label = prompt("Name this checkpoint", "Manual checkpoint");
                      if (!label) return;
                      const r = await createCheckpointAction(p.storeId, label);
                      if (!r.ok) return toast.error(r.error.message);
                      toast.success("Checkpoint saved");
                      void openHistory();
                    }}
                  >
                    <Plus /> Save checkpoint
                  </Button>
                </div>
                {history.checkpoints.length ? (
                  <ul className="divide-y divide-border rounded-md border border-border">
                    {history.checkpoints.map((c) => (
                      <li key={c.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                        <span className="flex-1">
                          {c.label}
                          <span className="block text-xs text-fg-muted">{when(c.createdAt)}</span>
                        </span>
                        <ConfirmDialog
                          title="Restore this checkpoint?"
                          description="Your current draft is replaced by this checkpoint. Save a checkpoint first if you want to keep it."
                          confirmLabel="Restore"
                          onConfirm={async () => {
                            await restore("checkpoint", c.id);
                            return true;
                          }}
                          trigger={
                            <Button size="sm" variant="ghost">
                              Restore
                            </Button>
                          }
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-fg-muted">No checkpoints yet. They are created automatically before theme switches and page deletions.</p>
                )}
              </section>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

function SectionRow({ section: s, active, first, last, onSelect, onToggle, onMove }: { section: SectionInstance; active: boolean; first: boolean; last: boolean; onSelect: () => void; onToggle: () => void; onMove: (d: -1 | 1) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
  const name = getSection(s.type)?.name ?? s.type;
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("group flex items-center rounded-md border bg-surface", active ? "border-brand bg-brand-soft" : "border-border hover:bg-surface-2", !s.enabled && "opacity-60", isDragging && "z-10 shadow-card")}>
      <button type="button" className="cursor-grab touch-none px-1 text-fg-subtle active:cursor-grabbing" aria-label={`Drag to reorder ${name}`} {...attributes} {...listeners}>
        <GripVertical className="size-4" />
      </button>
      <button type="button" className="min-w-0 flex-1 truncate py-2 pr-2 text-left text-sm" onClick={onSelect} aria-current={active ? "true" : undefined}>
        {name}
      </button>
      <span className="flex shrink-0 opacity-70 group-hover:opacity-100">
        <IconBtn label={s.enabled ? `Hide ${name}` : `Show ${name}`} onClick={onToggle}>
          {s.enabled ? <Eye /> : <EyeOff />}
        </IconBtn>
        <IconBtn label={`Move ${name} up`} disabled={first} onClick={() => onMove(-1)}>
          <ArrowUp />
        </IconBtn>
        <IconBtn label={`Move ${name} down`} disabled={last} onClick={() => onMove(1)}>
          <ArrowDown />
        </IconBtn>
      </span>
    </li>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Button type="button" variant="ghost" size="icon" className="size-7 [&_svg]:size-3.5" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  );
}

function move<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const n = [...list];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}
