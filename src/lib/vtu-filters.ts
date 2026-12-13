export type FilterableBranch = { id: string; code: string; name: string };
export type FilterableSemester = { id: string; number: number; label: string };
export type FilterableScheme = { id: string; name: string };
export type FilterableSubject = {
  id: string;
  name: string;
  code: string;
  branchId: string | null;
  semesterId: string | null;
  schemeId?: string | null;
};

export type FilterableResource = {
  id: string;
  title: string;
  description?: string | null;
  resourceType: string;
  moduleNumber?: number | null;
  subjectId?: string | null;
  subjectName?: string | null;
  subjectCode?: string | null;
  resourceSubjectCode?: string | null;
  semesterNumber?: number | null;
  branchCode?: string | null;
  subjectBranchCode?: string | null;
  schemeName?: string | null;
  schemeId?: string | null;
};

export type VtuFilterMeta = {
  branches: FilterableBranch[];
  semesters: FilterableSemester[];
  schemes: FilterableScheme[];
  subjects: FilterableSubject[];
};

const STOP_WORDS = new Set([
  "and",
  "for",
  "the",
  "of",
  "in",
  "with",
  "using",
  "to",
  "a",
  "stream",
]);

export function splitSubjectCodes(code?: string | null): string[] {
  if (!code) return [];
  const rawParts = code
    .toUpperCase()
    .split(/[/,\s]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const tokens: string[] = [];
  let prevFull = "";

  for (const part of rawParts) {
    // Expand shorthand suffixes like "202" in "BPHYC102/202" -> "BPHYC202"
    // or "207" in "BKBKK107/207" -> "BKBKK207" rather than emitting bare numbers.
    if (/^\d+[A-Z]?$/.test(part)) {
      if (prevFull) {
        const m = prevFull.match(/^([A-Z0-9]*?[A-Z])(\d+[A-Z]?)$/);
        if (m) {
          const [, prefix, baseSuffix] = m;
          if (part.length === baseSuffix.length) {
            tokens.push(`${prefix}${part}`);
          } else if (/^\d+$/.test(part) && part.length < baseSuffix.length) {
            const headLen = baseSuffix.length - part.length;
            const trailingAlpha = baseSuffix.match(/[A-Z]+$/)?.[0] ?? "";
            if (!trailingAlpha) {
              tokens.push(`${prefix}${baseSuffix.slice(0, headLen)}${part}`);
            } else if (part.length === baseSuffix.replace(/[A-Z]+$/, "").length) {
              tokens.push(`${prefix}${part}${trailingAlpha}`);
            }
          }
        }
      }
      continue;
    }

    tokens.push(part);
    prevFull = part;
  }

  return Array.from(new Set(tokens));
}

export function getResourceCodeTokens(resource: {
  subjectCode?: string | null;
  resourceSubjectCode?: string | null;
}): string[] {
  const combined = new Set<string>([
    ...splitSubjectCodes(resource.subjectCode),
    ...splitSubjectCodes(resource.resourceSubjectCode),
  ]);
  return Array.from(combined);
}

export function normalizeSchemeKey(schemeName?: string | null): string {
  return (schemeName ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s*scheme$/i, "")
    .trim();
}

export function normalizeCourseTitle(name?: string | null): string {
  return (name ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function areTitlesCompatible(a?: string | null, b?: string | null): boolean {
  const na = normalizeCourseTitle(a);
  const nb = normalizeCourseTitle(b);
  if (!na || !nb) return true;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;

  const wa = new Set(na.split(" ").filter((w) => w.length > 1 && !STOP_WORDS.has(w)));
  const wb = new Set(nb.split(" ").filter((w) => w.length > 1 && !STOP_WORDS.has(w)));
  if (wa.size === 0 || wb.size === 0) return true;

  let overlap = 0;
  for (const w of wa) {
    if (wb.has(w)) overlap++;
  }
  return overlap / Math.min(wa.size, wb.size) >= 0.75;
}

export function matchesBranchFilter(
  resource: FilterableResource,
  branchId: string,
  meta: VtuFilterMeta,
): boolean {
  if (!branchId) return true;
  const branch = meta.branches.find((b) => b.id === branchId);
  if (!branch) return true;

  if (resource.resourceType === "SYLLABUS") {
    if (resource.branchCode && resource.branchCode !== branch.code) return false;
    if (
      !resource.branchCode &&
      resource.subjectBranchCode &&
      resource.subjectBranchCode !== branch.code
    ) {
      return false;
    }
    if (!resource.branchCode && !resource.subjectBranchCode && resource.subjectCode) {
      const subj = meta.subjects.find(
        (s) => s.id === resource.subjectId || s.code === resource.subjectCode,
      );
      if (subj?.branchId && subj.branchId !== branchId) return false;
    }
    return true;
  }

  if (resource.branchCode || resource.subjectBranchCode) {
    return (
      resource.branchCode === branch.code ||
      resource.subjectBranchCode === branch.code
    );
  }
  return true;
}

export function matchesSemesterFilter(
  resource: FilterableResource,
  semesterId: string,
  meta: VtuFilterMeta,
): boolean {
  if (!semesterId) return true;
  const sem = meta.semesters.find((s) => s.id === semesterId);
  if (!sem) return true;

  const isCycle12 =
    (sem.number === 1 || sem.number === 2) &&
    (resource.semesterNumber === 1 || resource.semesterNumber === 2) &&
    (/\b1st\s*\/\s*2nd\s*Semester\b/i.test(resource.description ?? "") ||
      (resource.subjectCode ?? "").includes("102/202"));

  if (!isCycle12 && resource.semesterNumber && resource.semesterNumber !== sem.number) {
    return false;
  }
  return true;
}

export function matchesSchemeFilter(
  resource: FilterableResource,
  schemeId: string,
  meta: VtuFilterMeta,
): boolean {
  if (!schemeId) return true;
  const selectedScheme = meta.schemes.find((s) => s.id === schemeId);
  if (!selectedScheme) return true;

  const schemeKey = normalizeSchemeKey(selectedScheme.name);
  if (resource.schemeId && resource.schemeId !== schemeId) {
    if (!resource.schemeName?.toLowerCase().includes(schemeKey)) {
      return false;
    }
  } else if (
    resource.schemeName &&
    !resource.schemeName.toLowerCase().includes(schemeKey)
  ) {
    return false;
  }
  return true;
}

export function matchesSubjectFilter(
  resource: FilterableResource,
  subjectId: string,
  meta: VtuFilterMeta,
): boolean {
  if (!subjectId) return true;

  if (subjectId.startsWith("code:")) {
    const rawCode = subjectId.slice(5);
    const wantedTokens = splitSubjectCodes(rawCode);
    const resTokens = getResourceCodeTokens(resource);
    return (
      resource.subjectCode === rawCode ||
      resource.resourceSubjectCode === rawCode ||
      wantedTokens.some((tok) => resTokens.includes(tok))
    );
  }

  const subject = meta.subjects.find((s) => s.id === subjectId);
  if (!subject) {
    const tokens = getResourceCodeTokens(resource);
    return (
      resource.subjectCode === subjectId ||
      tokens.includes(subjectId.toUpperCase())
    );
  }

  if (resource.subjectId && resource.subjectId === subject.id) {
    return true;
  }

  // Prevent mixing subjects across different schemes (e.g. 2022 Applied Physics vs 2025 Quantum Physics)
  if (subject.schemeId && resource.schemeId && subject.schemeId !== resource.schemeId) {
    return false;
  }

  const targetTokens = splitSubjectCodes(subject.code);
  const resourceTokens = getResourceCodeTokens(resource);
  const hasCodeOverlap =
    resource.subjectCode === subject.code ||
    targetTokens.some((tok) => resourceTokens.includes(tok));

  if (!hasCodeOverlap) return false;
  return areTitlesCompatible(subject.name, resource.subjectName);
}

export function resolveSubjectIdFromParams(
  val: string | undefined,
  opts: {
    subjects: FilterableSubject[];
    branchId?: string;
    semesterId?: string;
    schemeId?: string;
  },
): string {
  if (!val) return "";
  const exactId = opts.subjects.find((s) => s.id === val);
  if (exactId) return exactId.id;

  const upper = val.trim().toUpperCase();
  const candidates = opts.subjects.filter(
    (s) =>
      s.code.toUpperCase() === upper ||
      splitSubjectCodes(s.code).includes(upper),
  );
  if (candidates.length === 0) return "";

  const scored = candidates
    .map((s) => {
      let score = 0;
      if (s.code.toUpperCase() === upper) score += 8;
      if (opts.branchId && s.branchId === opts.branchId) score += 4;
      if (opts.schemeId && s.schemeId === opts.schemeId) score += 4;
      if (opts.semesterId && s.semesterId === opts.semesterId) score += 2;
      return { s, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.s.id ?? "";
}

export function buildSubjectOptions({
  resources,
  meta,
  branchId,
  semesterId,
  schemeId,
  selectedSubjectId,
}: {
  resources: FilterableResource[];
  meta: VtuFilterMeta;
  branchId: string;
  semesterId: string;
  schemeId: string;
  selectedSubjectId: string;
}): Array<{ id: string; label: string }> {
  const subjectById = new Map(meta.subjects.map((s) => [s.id, s]));
  const schemeById = new Map(meta.schemes.map((s) => [s.id, s]));

  const scopedResources = resources.filter(
    (r) =>
      matchesBranchFilter(r, branchId, meta) &&
      matchesSemesterFilter(r, semesterId, meta) &&
      matchesSchemeFilter(r, schemeId, meta),
  );

  type Entry = {
    id: string;
    code: string;
    name: string;
    schemeLabel: string;
  };

  const entries = new Map<string, Entry>();
  for (const r of scopedResources) {
    const subj = r.subjectId ? subjectById.get(r.subjectId) : undefined;
    const code = subj?.code ?? r.subjectCode ?? "";
    const name = subj?.name ?? r.subjectName ?? "";
    if (!code || !name) continue;

    const rawScheme =
      r.schemeName ??
      (subj?.schemeId ? schemeById.get(subj.schemeId)?.name : undefined) ??
      "";
    const schemeLabel = normalizeSchemeKey(rawScheme).toUpperCase();
    const dedupKey = `${code.toUpperCase()}::${normalizeCourseTitle(name)}::${schemeLabel}`;

    if (!entries.has(dedupKey)) {
      entries.set(dedupKey, {
        id: subj?.id ?? `code:${code}`,
        code,
        name,
        schemeLabel,
      });
    }
  }

  // Keep selected subject visible if linked via URL query param
  if (selectedSubjectId) {
    const alreadyPresent = Array.from(entries.values()).some(
      (e) => e.id === selectedSubjectId,
    );
    if (!alreadyPresent) {
      const sel = subjectById.get(selectedSubjectId);
      if (sel) {
        const schemeLabel = sel.schemeId
          ? normalizeSchemeKey(schemeById.get(sel.schemeId)?.name).toUpperCase()
          : "";
        const dedupKey = `${sel.code.toUpperCase()}::${normalizeCourseTitle(sel.name)}::${schemeLabel}`;
        entries.set(dedupKey, {
          id: sel.id,
          code: sel.code,
          name: sel.name,
          schemeLabel,
        });
      }
    }
  }

  // Disambiguate with scheme ONLY when multiple distinct schemes share the same code
  const schemesByCode = new Map<string, Set<string>>();
  for (const e of entries.values()) {
    const k = e.code.toUpperCase();
    if (!schemesByCode.has(k)) schemesByCode.set(k, new Set());
    if (e.schemeLabel) schemesByCode.get(k)!.add(e.schemeLabel);
  }

  return Array.from(entries.values())
    .map((e) => {
      const hasMultiScheme = (schemesByCode.get(e.code.toUpperCase())?.size ?? 0) > 1;
      const suffix = hasMultiScheme && e.schemeLabel ? ` (${e.schemeLabel} Scheme)` : "";
      return {
        id: e.id,
        label: `${e.code} — ${e.name}${suffix}`,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}
