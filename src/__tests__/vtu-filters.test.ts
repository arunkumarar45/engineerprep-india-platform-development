import { describe, expect, it } from "vitest";
import {
  buildSubjectOptions,
  matchesBranchFilter,
  matchesSemesterFilter,
  matchesSubjectFilter,
  resolveSubjectIdFromParams,
  splitSubjectCodes,
  type FilterableResource,
  type VtuFilterMeta,
} from "@/lib/vtu-filters";

const META: VtuFilterMeta = {
  branches: [
    { id: "b-cse", code: "CSE", name: "Computer Science & Engineering" },
    { id: "b-ise", code: "ISE", name: "Information Science & Engineering" },
    { id: "b-aids", code: "AI&DS", name: "Artificial Intelligence & Data Science" },
    { id: "b-ece", code: "ECE", name: "Electronics & Communication Engineering" },
  ],
  semesters: [
    { id: "s1", number: 1, label: "1st Semester" },
    { id: "s2", number: 2, label: "2nd Semester" },
    { id: "s3", number: 3, label: "3rd Semester" },
    { id: "s4", number: 4, label: "4th Semester" },
  ],
  schemes: [
    { id: "sch-2022", name: "2022 Scheme" },
    { id: "sch-2025", name: "2025 Scheme" },
  ],
  subjects: [
    {
      id: "sub-phys-2022",
      code: "BPHYS102/202",
      name: "Applied Physics for CSE Stream",
      branchId: "b-cse",
      semesterId: "s2",
      schemeId: "sch-2022",
    },
    {
      id: "sub-phys-2025",
      code: "BPHYS102/202",
      name: "Quantum Physics and Applications (CSE stream)",
      branchId: "b-cse",
      semesterId: "s2",
      schemeId: "sch-2025",
    },
    {
      id: "sub-bad402",
      code: "BAD402",
      name: "Artificial Intelligence",
      branchId: "b-ise",
      semesterId: "s4",
      schemeId: "sch-2022",
    },
    {
      id: "sub-bis402",
      code: "BIS402",
      name: "Advanced Java",
      branchId: "b-cse",
      semesterId: "s4",
      schemeId: "sch-2022",
    },
    {
      id: "sub-bec301",
      code: "BEC301",
      name: "AV Mathematics-III for EC Engineering",
      branchId: "b-ece",
      semesterId: "s3",
      schemeId: "sch-2022",
    },
    {
      id: "sub-bmatec301",
      code: "BMATEC301/BEC301/BBM301",
      name: "AV Mathematics-III for EC/BM Engineering",
      branchId: "b-ece",
      semesterId: "s3",
      schemeId: "sch-2022",
    },
    {
      id: "sub-empty-25",
      code: "25BCS101",
      name: "Unused Placeholder Subject",
      branchId: "b-cse",
      semesterId: "s1",
      schemeId: "sch-2025",
    },
  ],
};

const RESOURCES: FilterableResource[] = [
  {
    id: "r-phys-22",
    title: "[BPHYS102/202] Applied Physics for CSE Stream — June/July 2024 (SEE)",
    resourceType: "QUESTION_PAPER",
    subjectId: "sub-phys-2022",
    subjectCode: "BPHYS102/202",
    subjectName: "Applied Physics for CSE Stream",
    semesterNumber: 2,
    branchCode: "CSE",
    subjectBranchCode: "CSE",
    schemeName: "2022 Scheme",
    schemeId: "sch-2022",
  },
  {
    id: "r-phys-25",
    title: "[BPHYS102/202] Quantum Physics and Applications — Dec/Jan 2025/2026 (SEE)",
    resourceType: "QUESTION_PAPER",
    subjectId: "sub-phys-2025",
    subjectCode: "BPHYS102/202",
    subjectName: "Quantum Physics and Applications (CSE stream)",
    semesterNumber: 2,
    branchCode: "CSE",
    subjectBranchCode: "CSE",
    schemeName: "2025 Scheme",
    schemeId: "sch-2025",
  },
  {
    id: "r-bad402",
    title: "[BAD402] Artificial Intelligence — June/July 2026 (SEE)",
    resourceType: "QUESTION_PAPER",
    subjectId: "sub-bad402",
    subjectCode: "BAD402",
    subjectName: "Artificial Intelligence",
    semesterNumber: 4,
    branchCode: "AI&DS",
    subjectBranchCode: "ISE",
    schemeName: "2022 Scheme",
    schemeId: "sch-2022",
  },
  {
    id: "r-bis402",
    title: "[BIS402] Advanced Java — June/July 2026 (SEE)",
    resourceType: "QUESTION_PAPER",
    subjectId: "sub-bis402",
    subjectCode: "BIS402",
    subjectName: "Advanced Java",
    semesterNumber: 4,
    branchCode: "ISE",
    subjectBranchCode: "CSE",
    schemeName: "2022 Scheme",
    schemeId: "sch-2022",
  },
  {
    id: "r-bmatec301",
    title: "[BMATEC301/BEC301/BBM301] AV Mathematics-III for EC/BM Engineering",
    resourceType: "QUESTION_PAPER",
    subjectId: "sub-bmatec301",
    subjectCode: "BMATEC301/BEC301/BBM301",
    resourceSubjectCode: "BMATEC301/BEC301/BBM301",
    subjectName: "AV Mathematics-III for EC/BM Engineering",
    semesterNumber: 3,
    branchCode: "ECE",
    subjectBranchCode: "ECE",
    schemeName: "2022 Scheme",
    schemeId: "sch-2022",
  },
];

const EXTRA_RESOURCES: FilterableResource[] = [
  ...RESOURCES,
  {
    id: "r-bphyc",
    title: "[BPHYC102/202] Applied Physics for Civil Engineering Stream",
    resourceType: "QUESTION_PAPER",
    subjectId: "sub-bphyc",
    subjectCode: "BPHYC102/202",
    subjectName: "Applied Physics for Civil Engineering Stream",
    semesterNumber: 2,
    branchCode: "CIV",
    subjectBranchCode: "CIV",
    schemeName: "2022 Scheme",
    schemeId: "sch-2022",
  },
  {
    id: "r-bkbkk",
    title: "[BKBKK107/207] Balake Kannada",
    resourceType: "QUESTION_PAPER",
    subjectId: "sub-bkbkk",
    subjectCode: "BKBKK107/207",
    subjectName: "Balake Kannada",
    semesterNumber: 2,
    branchCode: null,
    subjectBranchCode: null,
    schemeName: "2022 Scheme",
    schemeId: "sch-2022",
  },
  {
    id: "r-bkskk",
    title: "[BKSKK107/207] Samskrithika Kannada",
    resourceType: "QUESTION_PAPER",
    subjectId: "sub-bkskk",
    subjectCode: "BKSKK107/207",
    subjectName: "Samskrithika Kannada",
    semesterNumber: 2,
    branchCode: null,
    subjectBranchCode: null,
    schemeName: "2022 Scheme",
    schemeId: "sch-2022",
  },
];

const EXTRA_META: VtuFilterMeta = {
  ...META,
  subjects: [
    ...META.subjects,
    {
      id: "sub-bphyc",
      code: "BPHYC102/202",
      name: "Applied Physics for Civil Engineering Stream",
      branchId: "b-cse",
      semesterId: "s2",
      schemeId: "sch-2022",
    },
    {
      id: "sub-bkbkk",
      code: "BKBKK107/207",
      name: "Balake Kannada",
      branchId: null,
      semesterId: "s2",
      schemeId: "sch-2022",
    },
    {
      id: "sub-bkskk",
      code: "BKSKK107/207",
      name: "Samskrithika Kannada",
      branchId: null,
      semesterId: "s2",
      schemeId: "sch-2022",
    },
  ],
};

describe("VTU subject & resource filter helpers", () => {
  it("expands shorthand cycle suffixes without colliding /202 or /207 subjects", () => {
    expect(splitSubjectCodes("BPHYC102/202")).toEqual(["BPHYC102", "BPHYC202"]);
    expect(splitSubjectCodes("BKBKK107/207")).toEqual(["BKBKK107", "BKBKK207"]);
    expect(splitSubjectCodes("BMATEC301/BEC301/BBM301")).toEqual([
      "BMATEC301",
      "BEC301",
      "BBM301",
    ]);

    expect(matchesSubjectFilter(EXTRA_RESOURCES[5], "sub-phys-2022", EXTRA_META)).toBe(false);
    expect(matchesSubjectFilter(EXTRA_RESOURCES[6], "sub-bkskk", EXTRA_META)).toBe(false);
    expect(matchesSubjectFilter(EXTRA_RESOURCES[7], "sub-bkskk", EXTRA_META)).toBe(true);
  });

  it("keeps same-code different-scheme subjects distinct without mixing", () => {
    const options = buildSubjectOptions({
      resources: RESOURCES,
      meta: META,
      branchId: "b-cse",
      semesterId: "s2",
      schemeId: "",
      selectedSubjectId: "",
    });

    expect(options).toHaveLength(2);
    expect(options.map((o) => o.label)).toEqual([
      "BPHYS102/202 — Applied Physics for CSE Stream (2022 Scheme)",
      "BPHYS102/202 — Quantum Physics and Applications (CSE stream) (2025 Scheme)",
    ]);

    expect(matchesSubjectFilter(RESOURCES[0], "sub-phys-2022", META)).toBe(true);
    expect(matchesSubjectFilter(RESOURCES[1], "sub-phys-2022", META)).toBe(false);
    expect(matchesSubjectFilter(RESOURCES[1], "sub-phys-2025", META)).toBe(true);
    expect(matchesSubjectFilter(RESOURCES[0], "sub-phys-2025", META)).toBe(false);
  });

  it("matches cross-branch shared subjects on both resource branch and subject branch", () => {
    expect(matchesBranchFilter(RESOURCES[2], "b-aids", META)).toBe(true);
    expect(matchesBranchFilter(RESOURCES[2], "b-ise", META)).toBe(true);
    expect(matchesBranchFilter(RESOURCES[2], "b-ece", META)).toBe(false);

    expect(matchesBranchFilter(RESOURCES[3], "b-ise", META)).toBe(true);
    expect(matchesBranchFilter(RESOURCES[3], "b-cse", META)).toBe(true);
  });

  it("does not leak Sem 3/4 subjects when Sem 1 is selected", () => {
    expect(matchesSemesterFilter(RESOURCES[4], "s1", META)).toBe(false);
    expect(matchesSemesterFilter(RESOURCES[4], "s3", META)).toBe(true);

    const sem1Opts = buildSubjectOptions({
      resources: RESOURCES,
      meta: META,
      branchId: "",
      semesterId: "s1",
      schemeId: "",
      selectedSubjectId: "",
    });
    expect(sem1Opts.map((o) => o.id)).toEqual([
      "sub-phys-2022",
      "sub-phys-2025",
    ]);
    expect(sem1Opts.some((o) => o.id === "sub-empty-25")).toBe(false);
    expect(sem1Opts.some((o) => o.id === "sub-bmatec301")).toBe(false);
  });

  it("matches single code alias against slash-code resource cleanly", () => {
    expect(matchesSubjectFilter(RESOURCES[4], "sub-bec301", META)).toBe(true);
  });

  it("resolves URL ?subject= query param respecting scheme and branch", () => {
    expect(
      resolveSubjectIdFromParams("BPHYS102/202", {
        subjects: META.subjects,
        schemeId: "sch-2025",
      }),
    ).toBe("sub-phys-2025");

    expect(
      resolveSubjectIdFromParams("BEC301", {
        subjects: META.subjects,
        branchId: "b-ece",
      }),
    ).toBe("sub-bec301");
  });
});
