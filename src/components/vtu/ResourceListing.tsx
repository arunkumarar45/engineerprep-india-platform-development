"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookMarked,
  BookmarkX,
  FileStack,
  FileText,
  Filter,
  Inbox,
  RotateCcw,
  ScrollText,
  Search,
  Upload,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FilterDropdown,
  Pagination,
  SearchBar,
  useToast,
} from "@/components/ui";
import { ResourceCard } from "@/components/cards";
import { ResourceUploadDialog } from "./ResourceUploadDialog";
import { cn } from "@/lib/utils";
import {
  trackSearch,
  trackFileDownload,
  trackFilterSelection,
} from "@/lib/analytics";

export type ResourceRow = {
  id: string;
  title: string;
  description?: string | null;
  resourceType: string;
  moduleNumber?: number | null;
  fileSize: string;
  downloadCount: number;
  subjectName?: string | null;
  subjectCode?: string | null;
  semesterNumber?: number | null;
  branchCode?: string | null;
  fileUrl?: string;
  schemeName?: string | null;
  schemeId?: string | null;
};

export type FilterMeta = {
  branches: Array<{ id: string; code: string; name: string }>;
  semesters: Array<{ id: string; number: number; label: string }>;
  schemes: Array<{ id: string; name: string }>;
  subjects: Array<{
    id: string;
    name: string;
    code: string;
    branchId: string | null;
    semesterId: string | null;
    schemeId?: string | null;
  }>;
};

export function ResourceListing({
  resources,
  meta,
  bookmarkedIds,
  isLoggedIn,
  emptyTitle = "No resources found",
  emptyMessage = "Try adjusting your search terms or resetting the filters.",
  basePath,
  initialPage = 1,
  initialQ = "",
  initialBranchId = "",
  initialSemesterId = "",
  initialSchemeId = "",
  initialSubjectId = "",
  initialModule = "",
}: {
  resources: ResourceRow[];
  meta: FilterMeta;
  bookmarkedIds: string[];
  isLoggedIn: boolean;
  emptyTitle?: string;
  emptyMessage?: string;
  basePath?: string;
  initialPage?: number;
  initialQ?: string;
  initialBranchId?: string;
  initialSemesterId?: string;
  initialSchemeId?: string;
  initialSubjectId?: string;
  initialModule?: string;
}) {
  const router = useRouter();
  const { push } = useToast();
  const [q, setQ] = useState(initialQ);
  const [branchId, setBranchId] = useState(initialBranchId);
  const [semesterId, setSemesterId] = useState(initialSemesterId);
  const [schemeId, setSchemeId] = useState(initialSchemeId);
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [module, setModule] = useState(initialModule);
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [prevInitialPage, setPrevInitialPage] = useState(initialPage);
  if (prevInitialPage !== initialPage) {
    setPrevInitialPage(initialPage);
    setPage(Math.max(1, initialPage));
  }
  const [bookmarks, setBookmarks] = useState<string[]>(bookmarkedIds);
  const [busy, setBusy] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeFilterCount = [branchId, semesterId, schemeId, subjectId, module].filter(Boolean).length;
  const isUnfilteredBrowse = Boolean(basePath) && !q.trim() && activeFilterCount === 0;

  const pageSize = 9;

  const subjectOptions = useMemo(() => {
    const selectedBranch = meta.branches.find((b) => b.id === branchId);
    const selectedSem = meta.semesters.find((s) => s.id === semesterId);
    const selectedScheme = meta.schemes.find((s) => s.id === schemeId);

    let list = meta.subjects;
    if (branchId) {
      list = list.filter((s) => {
        if (s.branchId === branchId) return true;
        if (selectedBranch && s.code.includes(selectedBranch.code)) return true;
        return false;
      });
    }
    if (semesterId) {
      list = list.filter((s) => {
        if (s.semesterId === semesterId) return true;
        if (selectedSem && s.code.includes(String(selectedSem.number))) return true;
        return false;
      });
    }
    if (schemeId) {
      const schemeKey = selectedScheme?.name.replace(/\s*Scheme$/i, "").trim().toLowerCase();
      list = list.filter((s) => {
        if (!s.schemeId || s.schemeId === schemeId) return true;
        if (schemeKey && s.code.startsWith(schemeKey.slice(-2))) return true;
        return false;
      });
    }

    const map = new Map<string, { id: string; label: string }>();
    for (const s of list) {
      if (!map.has(s.code)) {
        map.set(s.code, { id: s.id, label: `${s.code} — ${s.name}` });
      }
    }

    // Also include any subjects appearing in current loaded resources that match branch & sem
    for (const r of resources) {
      if (r.subjectCode && r.subjectName && !map.has(r.subjectCode)) {
        if (selectedBranch && r.branchCode && r.branchCode !== selectedBranch.code) continue;
        if (selectedSem && r.semesterNumber && r.semesterNumber !== selectedSem.number) {
          const isCycle12 =
            (selectedSem.number === 1 || selectedSem.number === 2) &&
            (r.semesterNumber === 1 || r.semesterNumber === 2) &&
            /\b1st\s*\/\s*2nd\s*Semester\b/i.test(r.description ?? "");
          if (!isCycle12) continue;
        }
        map.set(r.subjectCode, { id: r.subjectCode, label: `${r.subjectCode} — ${r.subjectName}` });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [meta.subjects, meta.branches, meta.semesters, meta.schemes, resources, branchId, semesterId, schemeId]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return resources.filter((resource) => {
      if (needle) {
        const hay = `${resource.title} ${resource.subjectName ?? ""} ${resource.subjectCode ?? ""} ${resource.description ?? ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      if (subjectId) {
        // subjectId matches either subject id or code
        const subject = meta.subjects.find((s) => s.id === subjectId);
        const targetCode = subject ? subject.code : subjectId;
        if (resource.subjectCode !== targetCode) return false;
      }
      if (branchId) {
        const branch = meta.branches.find((b) => b.id === branchId);
        if (branch) {
          if (resource.resourceType === "SYLLABUS") {
            // Strict branch enforcement: never substitute or leak other branch syllabi
            if (resource.branchCode && resource.branchCode !== branch.code) return false;
            if (!resource.branchCode && resource.subjectCode) {
              const subj = meta.subjects.find((s) => s.code === resource.subjectCode);
              if (subj && subj.branchId && subj.branchId !== branchId) return false;
            }
          } else {
            if (resource.branchCode && resource.branchCode !== branch.code) return false;
          }
        }
      }
      if (semesterId) {
        const sem = meta.semesters.find((s) => s.id === semesterId);
        if (sem) {
          const isCycle12 =
            (sem.number === 1 || sem.number === 2) &&
            (resource.semesterNumber === 1 || resource.semesterNumber === 2) &&
            /\b1st\s*\/\s*2nd\s*Semester\b/i.test(resource.description ?? "");
          if (!isCycle12 && resource.semesterNumber && resource.semesterNumber !== sem.number)
            return false;
        }
      }
      if (schemeId) {
        const selectedScheme = meta.schemes.find((s) => s.id === schemeId);
        if (selectedScheme) {
          const schemeKey = selectedScheme.name.trim().toLowerCase().replace(" scheme", "");
          if (resource.schemeId && resource.schemeId !== schemeId) {
            if (!resource.schemeName?.toLowerCase().includes(schemeKey)) {
              return false;
            }
          } else if (resource.schemeName && !resource.schemeName.toLowerCase().includes(schemeKey)) {
            return false;
          }
        }
      }
      if (module && String(resource.moduleNumber ?? "") !== module) return false;
      return true;
    });
  }, [resources, q, subjectId, branchId, semesterId, schemeId, module, meta]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * pageSize, current * pageSize);

  useEffect(() => {
    if (q.trim().length >= 2) {
      const timer = window.setTimeout(() => {
        trackSearch(q, "vtu_resources", filtered.length);
      }, 500);
      return () => window.clearTimeout(timer);
    }
  }, [q, filtered.length]);

  function reset() {
    setQ("");
    setBranchId("");
    setSemesterId("");
    setSchemeId("");
    setSubjectId("");
    setModule("");
    setPage(1);
  }

  async function download(resource: ResourceRow) {
    if (!isLoggedIn) {
      router.push("/login?next=" + encodeURIComponent(window.location.pathname));
      return;
    }
    setBusy(resource.id);
    try {
      const res = await fetch(`/api/v1/resources/download/${resource.id}`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok && json.data?.fileUrl) {
        trackFileDownload({
          fileName: resource.title,
          fileUrl: json.data.fileUrl,
          resourceType: resource.resourceType,
          resourceTitle: resource.title,
          subjectCode: resource.subjectCode,
        });
        window.open(json.data.fileUrl, "_blank", "noopener");
        push({
          title: "Download started",
          description: resource.title,
          tone: "success",
        });
        router.refresh();
      } else {
        push({ title: "Download failed", description: json.message, tone: "error" });
      }
    } finally {
      setBusy(null);
    }
  }

  async function toggleBookmark(resource: ResourceRow) {
    if (!isLoggedIn) {
      router.push("/login?next=" + encodeURIComponent(window.location.pathname));
      return;
    }
    setBusy(resource.id);
    try {
      const res = await fetch(`/api/v1/resources/bookmark/${resource.id}`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok) {
        const isBookmarked = Boolean(json.data?.bookmarked);
        setBookmarks((prev) =>
          isBookmarked
            ? [...prev, resource.id]
            : prev.filter((id) => id !== resource.id),
        );
        push({
          title: isBookmarked ? "Bookmarked" : "Bookmark removed",
          description: resource.title,
          tone: isBookmarked ? "success" : "info",
        });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      {showUpload && (
        <ResourceUploadDialog
          meta={meta}
          onClose={() => setShowUpload(false)}
        />
      )}

      {/* Filters */}
      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1">
            <p className="epi-label">Search by subject, semester or topic</p>
            <SearchBar
              value={q}
              onChange={(value) => {
                setQ(value);
                setPage(1);
              }}
              placeholder="Search notes, question papers, syllabus…"
            />
          </div>

          {/* Mobile Filter Toggle Button */}
          <div className="flex items-center justify-between gap-2 lg:hidden">
            <Button
              type="button"
              variant={activeFilterCount > 0 ? "secondary" : "outline"}
              size="sm"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="flex-1 sm:flex-initial"
            >
              <Filter className="size-3.5" />
              <span>{mobileFiltersOpen ? "Hide Filters" : "Filter Resources"}</span>
              {activeFilterCount > 0 && (
                <span className="ml-1 rounded-full bg-brand-500 px-1.5 py-0.2 text-[0.65rem] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </Button>
            {activeFilterCount > 0 && (
              <Button size="sm" variant="ghost" onClick={reset}>
                <RotateCcw className="size-3.5" /> Reset
              </Button>
            )}
          </div>

          {/* Filter Dropdowns: Collapsible on mobile, inline on desktop */}
          <div
            className={cn(
              "grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:flex lg:items-end",
              mobileFiltersOpen ? "grid" : "hidden lg:flex",
            )}
          >
            <div className="min-w-0">
              <p className="epi-label">Branch</p>
              <FilterDropdown
                label="Branch"
                value={branchId}
                onChange={(value) => {
                  setBranchId(value);
                  setSubjectId("");
                  setPage(1);
                  if (value) {
                    const b = meta.branches.find((item) => item.id === value);
                    trackFilterSelection("branch", b ? b.code : value);
                  }
                }}
                className="w-full lg:w-auto"
                options={[
                  { id: "", label: "All Branches" },
                  ...meta.branches.map((b) => ({ id: b.id, label: b.code })),
                ]}
              />
            </div>
            <div className="min-w-0">
              <p className="epi-label">Semester</p>
              <FilterDropdown
                label="Semester"
                value={semesterId}
                onChange={(value) => {
                  setSemesterId(value);
                  setSubjectId("");
                  setPage(1);
                  if (value) {
                    const s = meta.semesters.find((item) => item.id === value);
                    trackFilterSelection("semester", s ? `Sem ${s.number}` : value);
                  }
                }}
                className="w-full lg:w-auto"
                options={[
                  { id: "", label: "All Semesters" },
                  ...meta.semesters.map((s) => ({
                    id: s.id,
                    label: `Semester ${s.number}`,
                  })),
                ]}
              />
            </div>
            <div className="min-w-0">
              <p className="epi-label">Scheme</p>
              <FilterDropdown
                label="Scheme"
                value={schemeId}
                onChange={(value) => {
                  setSchemeId(value);
                  setPage(1);
                  if (value) {
                    const sc = meta.schemes.find((item) => item.id === value);
                    trackFilterSelection("scheme", sc ? sc.name : value);
                  }
                }}
                className="w-full lg:w-auto"
                options={[
                  { id: "", label: "All Schemes" },
                  ...meta.schemes.map((s) => ({ id: s.id, label: s.name })),
                ]}
              />
            </div>
            <div className="min-w-0 sm:col-span-2 md:col-span-1">
              <p className="epi-label">Subject</p>
              <FilterDropdown
                label="Subject"
                value={subjectId}
                onChange={(value) => {
                  setSubjectId(value);
                  setPage(1);
                  if (value) {
                    trackFilterSelection("subject", value);
                  }
                }}
                className="w-full lg:min-w-40"
                options={[
                  { id: "", label: "All Subjects" },
                  ...subjectOptions,
                ]}
              />
            </div>
            <div className="min-w-0">
              <p className="epi-label">Module</p>
              <FilterDropdown
                label="Module"
                value={module}
                onChange={(value) => {
                  setModule(value);
                  setPage(1);
                  if (value) {
                    trackFilterSelection("module", `Module ${value}`);
                  }
                }}
                className="w-full lg:w-auto"
                options={[
                  { id: "", label: "All Modules" },
                  ...Array.from({ length: 5 }, (_, i) => ({
                    id: String(i + 1),
                    label: `Module ${i + 1}`,
                  })),
                ]}
              />
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <p className="inline-flex items-center gap-1.5 text-xs text-ink-500">
            <Filter className="size-3.5" />
            <span className="font-bold text-ink-900">{filtered.length}</span>{" "}
            resources match your filters
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={reset}>
              <RotateCcw className="size-3.5" /> Reset Filters
            </Button>
            <Button
              size="sm"
              onClick={() => setShowUpload(true)}
            >
              <Upload className="size-3.5" /> Upload Resource
            </Button>
          </div>
        </div>
      </Card>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Inbox className="size-6" />}
          title={
            (branchId || semesterId || schemeId || subjectId)
              ? "Syllabus not available for this selection"
              : emptyTitle
          }
          message={
            (branchId || semesterId || schemeId || subjectId)
              ? "No official VTU curriculum document has been verified for this specific branch, scheme and semester yet. Unrelated syllabi are never substituted."
              : emptyMessage
          }
          action={
            <div className="flex gap-2">
              <Button variant="outline" onClick={reset}>
                Reset Filters
              </Button>
              <Button
                onClick={() => setShowUpload(true)}
              >
                <Upload className="size-3.5" /> Upload a Resource
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((resource) => (
              <ResourceCard
                key={resource.id}
                resource={resource}
                bookmarked={bookmarks.includes(resource.id)}
                onBookmark={() => toggleBookmark(resource)}
                onDownload={() => download(resource)}
                downloading={busy === resource.id}
              />
            ))}
          </div>
          <div className="mt-5">
            <Pagination
              page={current}
              pages={pages}
              total={filtered.length}
              onChange={setPage}
              getPageHref={
                isUnfilteredBrowse && basePath
                  ? (n) => (n <= 1 ? basePath : `${basePath}?page=${n}`)
                  : undefined
              }
            />
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------- Downloads listing ------------------------ */

export function DownloadList({
  downloads,
}: {
  downloads: Array<{
    id: string;
    title: string | null;
    fileSize: string | null;
    fileUrl: string | null;
    resourceType: string | null;
    downloadedAt: Date | string;
  }>;
}) {
  const [q, setQ] = useState("");
  const filtered = downloads.filter((d) =>
    (d.title ?? "").toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <div>
      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <p className="epi-label">Search your downloads</p>
            <SearchBar
              value={q}
              onChange={setQ}
              placeholder="Search downloaded resources…"
            />
          </div>
          <Badge tone="brand" className="h-9 justify-center px-3">
            <FileStack className="size-3.5" /> {filtered.length} files
          </Badge>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="size-6" />}
          title="No downloads yet"
          message="Download VTU notes and question papers to see them here."
        />
      ) : (
        <Card className="divide-y divide-line">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center gap-3 px-4 py-3"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-500">
                {item.resourceType === "QUESTION_PAPER" ? (
                  <ScrollText className="size-4" />
                ) : (
                  <FileText className="size-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink-900">
                  {item.title}
                </p>
                <p className="text-[0.68rem] text-ink-500">
                  {new Date(item.downloadedAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                  {item.fileSize ? ` · ${item.fileSize}` : ""}
                </p>
              </div>
              {item.fileUrl && (
                <a
                  href={item.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-bold text-ink-900 hover:border-brand-300 hover:text-brand-600"
                >
                  <FileText className="size-3.5" /> Open
                </a>
              )}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

export { BookmarkX, cn };
