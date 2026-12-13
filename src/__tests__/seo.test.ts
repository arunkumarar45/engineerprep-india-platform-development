/**
 * Technical SEO Regression Tests — EngineerPrep India
 *
 * Verifies:
 *  - Published /vtu/view/[id] resources are indexable with self-referencing canonicals
 *  - Unpublished (DRAFT/ARCHIVED) resources stay noindex without double title suffix
 *  - Empty VTU categories & filtered query variants stay noindex, follow
 *  - Populated VTU categories & /jobs pagination generate self-referencing canonicals
 *  - Closed/expired jobs are excluded from indexing and sitemap
 *  - /placements/dsa-patterns/[patternId] uses pattern.name (never "undefined")
 *  - /placements/roadmaps/[roadmapId] does not repeat "Roadmap Roadmap"
 *  - sitemap.ts excludes /vtu/upload, empty categories, and synthetic fake lastmod dates
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQueries = vi.hoisted(() => ({
  getResourceById: vi.fn(),
  getResourceStats: vi.fn(),
  getOpportunity: vi.fn(),
  getOpportunities: vi.fn(),
  getDsaPattern: vi.fn(),
  getRoadmap: vi.fn(),
  getDsaSheets: vi.fn(),
  getDsaPatterns: vi.fn(),
  getRoadmaps: vi.fn(),
  getMockTests: vi.fn(),
  getPublishedResourcesForSitemap: vi.fn(),
  getResources: vi.fn(),
  getBranches: vi.fn(),
  getSemesters: vi.fn(),
  getSchemes: vi.fn(),
  getSubjects: vi.fn(),
  getBookmarks: vi.fn(),
  getDownloads: vi.fn(),
  getVtuUpdates: vi.fn(),
  getApplications: vi.fn(),
  getSavedOpportunityIds: vi.fn(),
}));

vi.mock("@/lib/queries", () => mockQueries);
vi.mock("@/lib/auth", () => ({ getSessionUser: vi.fn().mockResolvedValue(null) }));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  useRouter: vi.fn(),
}));
vi.mock("@/components/layout", () => ({ PageHeader: () => null }));
vi.mock("@/components/ui", () => ({ Badge: () => null, Button: () => null, Card: () => null, EmptyState: () => null }));
vi.mock("@/components/cards", () => ({ UpdateCard: () => null }));
vi.mock("@/components/vtu/ResourceListing", () => ({ DownloadList: () => null, ResourceListing: () => null }));
vi.mock("@/components/jobs/JobBoard", () => ({ JobBoard: () => null }));
vi.mock("@/components/jobs/CompanyLogo", () => ({ CompanyLogo: () => null }));
vi.mock("@/app/(app)/jobs/[jobId]/JobApplyButton", () => ({ JobApplyButton: () => null }));
vi.mock("@/components/seo/JsonLd", () => ({
  BreadcrumbsJsonLd: () => null,
  LearningResourceJsonLd: () => null,
  JobPostingJsonLd: () => null,
}));
vi.mock("@/db", () => ({ db: {} }));

describe("SEO Metadata & Sitemap Compliance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("marks PUBLISHED /vtu/view/[id] resources indexable with self-referencing canonical", async () => {
    mockQueries.getResourceById.mockResolvedValue({
      id: "res-123",
      title: "[BCS702] Parallel Computing – PYQ",
      description: "Official VTU Parallel Computing previous year question paper.",
      resourceType: "QUESTION_PAPER",
      status: "PUBLISHED",
      branchCode: "CSE",
    });

    const { generateMetadata } = await import("@/app/(app)/vtu/view/[id]/page");
    const meta = await generateMetadata({ params: Promise.resolve({ id: "res-123" }) });

    expect(meta.robots).toBeUndefined();
    expect(meta.alternates?.canonical).toBe("https://engineerprep-india.vercel.app/vtu/view/res-123");
    expect(String(meta.title)).toContain("(CSE)");
    expect(String(meta.title)).not.toContain("EngineerPrep India");
  });

  it("keeps non-PUBLISHED /vtu/view/[id] resources noindex without homepage canonical or double suffix", async () => {
    mockQueries.getResourceById.mockResolvedValue({
      id: "draft-1",
      title: "Unpublished Draft Notes",
      description: null,
      resourceType: "NOTES",
      status: "DRAFT",
      branchCode: "CSE",
    });

    const { generateMetadata } = await import("@/app/(app)/vtu/view/[id]/page");
    const meta = await generateMetadata({ params: Promise.resolve({ id: "draft-1" }) });

    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(meta.alternates?.canonical).toBeUndefined();
    expect(meta.title).toBe("Unpublished Draft Notes");
  });

  it("excludes empty VTU categories and filter URLs from index while indexing clean pages", async () => {
    mockQueries.getResourceStats.mockResolvedValue({
      NOTES: 255,
      QUESTION_PAPER: 970,
      SYLLABUS: 316,
      LAB_MANUAL: 0,
      ASSIGNMENT: 0,
    });

    const { generateMetadata } = await import("@/app/(app)/vtu/[section]/page");

    const emptyLab = await generateMetadata({
      params: Promise.resolve({ section: "lab-manuals" }),
      searchParams: Promise.resolve({}),
    });
    expect(emptyLab.robots).toEqual({ index: false, follow: true });

    const filteredNotes = await generateMetadata({
      params: Promise.resolve({ section: "notes" }),
      searchParams: Promise.resolve({ module: "1" }),
    });
    expect(filteredNotes.robots).toEqual({ index: false, follow: true });

    const pagedNotes = await generateMetadata({
      params: Promise.resolve({ section: "notes" }),
      searchParams: Promise.resolve({ page: "2" }),
    });
    expect(pagedNotes.robots).toBeUndefined();
    expect(pagedNotes.alternates?.canonical).toBe("https://engineerprep-india.vercel.app/vtu/notes?page=2");
    expect(String(pagedNotes.title)).toContain("Page 2");

    const downloads = await generateMetadata({
      params: Promise.resolve({ section: "downloads" }),
      searchParams: Promise.resolve({}),
    });
    expect(downloads.robots).toEqual({ index: false, follow: false });
    expect(downloads.title).toBe("My Downloads");
  });

  it("marks CLOSED and expired jobs noindex while indexing open active verified jobs", async () => {
    const { generateMetadata } = await import("@/app/(app)/jobs/[jobId]/page");

    mockQueries.getOpportunity.mockResolvedValueOnce({
      id: "job-open",
      title: "Software Engineer",
      companyName: "Acme",
      location: "Bengaluru",
      description: "Entry-level backend engineering role.",
      status: "OPEN",
      isAggregated: true,
      verificationStatus: "VERIFIED",
      applicationDeadline: new Date(Date.now() + 86400_000 * 10),
    });
    const openMeta = await generateMetadata({ params: Promise.resolve({ jobId: "job-open" }) });
    expect(openMeta.robots).toBeUndefined();
    expect(openMeta.alternates?.canonical).toBe("https://engineerprep-india.vercel.app/jobs/job-open");

    mockQueries.getOpportunity.mockResolvedValueOnce({
      id: "job-expired",
      title: "Old Drive",
      companyName: "TCS",
      location: "Pan India",
      description: "Expired drive",
      status: "OPEN",
      isAggregated: false,
      verificationStatus: "PENDING_VALIDATION",
      applicationDeadline: new Date("2025-01-01T00:00:00Z"),
    });
    const expMeta = await generateMetadata({ params: Promise.resolve({ jobId: "job-expired" }) });
    expect(expMeta.robots).toEqual({ index: false, follow: true });
    expect(expMeta.alternates).toBeUndefined();

    mockQueries.getOpportunity.mockResolvedValueOnce({
      id: "job-closed",
      title: "Closed Intern",
      companyName: "Microsoft",
      location: "Hyderabad",
      description: "Closed role",
      status: "CLOSED",
      isAggregated: false,
      verificationStatus: "PENDING_VALIDATION",
      applicationDeadline: null,
    });
    const closedMeta = await generateMetadata({ params: Promise.resolve({ jobId: "job-closed" }) });
    expect(closedMeta.robots).toEqual({ index: false, follow: true });
  });

  it("fixes DSA Pattern undefined title and Roadmap duplicated word", async () => {
    mockQueries.getDsaPattern.mockResolvedValue({
      pattern: {
        name: "Backtracking",
        slug: "backtracking",
        summary: "Explore recursive decision trees cleanly.",
      },
      problems: [{ id: "1" }, { id: "2" }],
    });
    const patternMod = await import("@/app/(app)/placements/dsa-patterns/[patternId]/page");
    const patternMeta = await patternMod.generateMetadata({
      params: Promise.resolve({ patternId: "backtracking" }),
    });
    expect(String(patternMeta.title)).toBe("Backtracking Pattern – LeetCode Problem Guide");
    expect(String(patternMeta.description)).toContain("recursive decision trees");

    mockQueries.getRoadmap.mockResolvedValue({
      roadmap: {
        title: "AI/ML Engineer Roadmap",
        slug: "ai-ml-engineer-roadmap",
        description: "Complete step-by-step AI/ML learning track.",
      },
      stages: [],
      topics: [],
    });
    const roadmapMod = await import("@/app/(app)/placements/roadmaps/[roadmapId]/page");
    const roadmapMeta = await roadmapMod.generateMetadata({
      params: Promise.resolve({ roadmapId: "ai-ml-engineer-roadmap" }),
    });
    expect(String(roadmapMeta.title)).toBe("AI/ML Engineer Roadmap – Learning Path & Guide");
  });

  it("marks /vtu/upload noindex and excludes it plus empty categories from sitemap without fake lastmod", async () => {
    const uploadMod = await import("@/app/(app)/vtu/upload/page");
    expect(uploadMod.metadata.robots).toEqual({ index: false, follow: true });
    expect(uploadMod.metadata.alternates?.canonical).toBeUndefined();

    const realResDate = new Date("2026-12-01T10:00:00Z");
    const realJobDate = new Date("2026-12-05T08:00:00Z");
    mockQueries.getDsaSheets.mockResolvedValue([{ slug: "striver-a2z", updatedAt: new Date("2026-11-20T00:00:00Z") }]);
    mockQueries.getDsaPatterns.mockResolvedValue([{ slug: "two-pointers" }]);
    mockQueries.getRoadmaps.mockResolvedValue([{ slug: "backend-roadmap" }]);
    mockQueries.getMockTests.mockResolvedValue([{ id: "mt-1", createdAt: new Date("2026-10-01T00:00:00Z") }]);
    mockQueries.getOpportunities.mockResolvedValue([{ id: "job-1", postedAt: realJobDate, lastVerifiedAt: realJobDate }]);
    mockQueries.getPublishedResourcesForSitemap.mockResolvedValue([{ id: "res-1", updatedAt: realResDate, createdAt: realResDate }]);
    mockQueries.getResourceStats.mockResolvedValue({
      NOTES: 10,
      QUESTION_PAPER: 20,
      SYLLABUS: 5,
      LAB_MANUAL: 0,
      ASSIGNMENT: 0,
    });

    const { default: sitemap } = await import("@/app/sitemap");
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls).toContain("https://engineerprep-india.vercel.app");
    expect(urls).toContain("https://engineerprep-india.vercel.app/vtu/notes");
    expect(urls).toContain("https://engineerprep-india.vercel.app/vtu/view/res-1");
    expect(urls).toContain("https://engineerprep-india.vercel.app/jobs/job-1");
    expect(urls).not.toContain("https://engineerprep-india.vercel.app/vtu/upload");
    expect(urls).not.toContain("https://engineerprep-india.vercel.app/vtu/lab-manuals");
    expect(urls).not.toContain("https://engineerprep-india.vercel.app/vtu/assignments");

    const vtuHub = entries.find((e) => e.url === "https://engineerprep-india.vercel.app/vtu");
    const patternEntry = entries.find((e) => e.url.endsWith("/two-pointers"));
    const resEntry = entries.find((e) => e.url.endsWith("/res-1"));
    expect(vtuHub?.lastModified).toBeUndefined();
    expect(patternEntry?.lastModified).toBeUndefined();
    expect(resEntry?.lastModified).toEqual(realResDate);
  });
});
