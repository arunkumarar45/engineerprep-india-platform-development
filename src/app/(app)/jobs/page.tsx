import type { Metadata } from "next";
import { PageHeader } from "@/components/layout";
import { Badge } from "@/components/ui";
import { JobBoard } from "@/components/jobs/JobBoard";
import { getApplications, getOpportunities, getSavedOpportunityIds } from "@/lib/queries";
import { getSessionUser } from "@/lib/auth";
import { BreadcrumbsJsonLd } from "@/components/seo/JsonLd";
import { absoluteUrl } from "@/lib/site-config";

type JobsSearchParams = {
  type?: string;
  view?: string;
  page?: string;
  q?: string;
  mode?: string;
  batch?: string;
  location?: string;
  branch?: string;
  experience?: string;
  sort?: string;
};

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<JobsSearchParams>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const hasFilter = Boolean(
    sp.q?.trim() ||
      sp.view ||
      (sp.type && sp.type !== "ALL") ||
      sp.mode ||
      sp.batch ||
      sp.location ||
      sp.branch ||
      sp.experience ||
      sp.sort,
  );

  const baseTitle = "Fresher Jobs & Internships for Engineering Students in India";
  const baseDesc =
    "Explore verified software engineering fresher jobs, tech internships, and off-campus recruitment drives across Bangalore, Hyderabad, Pune, and India.";

  if (hasFilter) {
    return {
      title: baseTitle,
      description: baseDesc,
      robots: { index: false, follow: true },
    };
  }

  const pageNum = Math.max(1, parseInt(sp.page || "1", 10) || 1);
  const path = pageNum > 1 ? `/jobs?page=${pageNum}` : "/jobs";
  const canonicalUrl = absoluteUrl(path);
  const pageTitle = pageNum > 1 ? `${baseTitle} – Page ${pageNum}` : baseTitle;

  return {
    title: pageTitle,
    description: baseDesc,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: pageNum > 1
        ? `Fresher Jobs & Internships – Page ${pageNum} | EngineerPrep India`
        : "Fresher Jobs & Internships for Engineers | EngineerPrep India",
      description:
        "Find entry-level developer roles, campus hiring alerts, and paid engineering internships.",
      url: canonicalUrl,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: pageNum > 1
        ? `Fresher Jobs & Internships – Page ${pageNum} | EngineerPrep India`
        : "Fresher Jobs & Internships for Engineers | EngineerPrep India",
      description:
        "Find entry-level developer roles, campus hiring alerts, and paid engineering internships.",
    },
  };
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<JobsSearchParams>;
}) {
  const { type, view, page } = await searchParams;
  const user = await getSessionUser();

  const [jobs, savedIds, applications] = await Promise.all([
    getOpportunities({ excludeExpired: true }),
    user ? getSavedOpportunityIds(user.id) : Promise.resolve(new Set<string>()),
    user ? getApplications(user.id) : Promise.resolve([]),
  ]);

  // Strip large HTML description blobs from list props (~2.5MB RSC savings; details load on /jobs/[jobId])
  const listJobs = jobs.map(({ description: _desc, ...rest }) => rest);

  const initialType =
    type && ["JOB", "INTERNSHIP", "OFF_CAMPUS"].includes(type) ? type : "ALL";
  const initialPage = Math.max(1, parseInt(page || "1", 10) || 1);

  return (
    <>
      <BreadcrumbsJsonLd
        items={[
          { name: "Home", url: "/" },
          { name: "Jobs & Internships", url: "/jobs" },
        ]}
      />
      <PageHeader
        breadcrumb={[{ label: "Jobs & Internships" }]}
        title="Jobs & Internships"
        subtitle="Discover verified job and internship opportunities for students."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {view === "companies" && <Badge tone="brand">Company pages</Badge>}
            <Badge tone="neutral">{jobs.length} live opportunities</Badge>
          </div>
        }
      />

      {view === "companies" && (
        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { name: "Microsoft", logoText: "MS", tint: "#00A4EF", roles: 12 },
            { name: "Amazon", logoText: "AZ", tint: "#FF9900", roles: 24 },
            { name: "Google", logoText: "GO", tint: "#4285F4", roles: 8 },
            { name: "TCS", logoText: "TC", tint: "#1F3A93", roles: 40 },
            { name: "Infosys", logoText: "IN", tint: "#007CC3", roles: 35 },
            { name: "Wipro", logoText: "WI", tint: "#341E6B", roles: 22 },
            { name: "Zoho", logoText: "ZO", tint: "#E42527", roles: 9 },
          ].map((company) => (
            <div key={company.name} className="epi-card flex items-center gap-3 p-4">
              <span
                className="grid size-10 shrink-0 place-items-center rounded-xl text-sm font-extrabold text-white"
                style={{ background: company.tint }}
              >
                {company.logoText}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink-900">
                  {company.name}
                </p>
                <p className="text-[0.68rem] text-ink-500">
                  {company.roles} open roles
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <JobBoard
        jobs={listJobs as never}
        savedIds={[...savedIds]}
        appliedIds={applications
          .map((a) => a.opportunityId)
          .filter((id): id is string => Boolean(id))}
        isLoggedIn={Boolean(user)}
        isAdmin={user?.role === "ADMIN"}
        initialType={initialType}
        initialPage={initialPage}
        basePath="/jobs"
      />

      {/* Aggregator disclaimer */}
      <div className="mt-10 border-t border-line pt-6">
        <p className="text-xs leading-relaxed text-ink-400">
          <strong className="font-medium text-ink-500">Disclaimer:</strong>{" "}
          EngineerPrep India is an independent job discovery and aggregation platform.
          Job listings are collected from publicly accessible sources and third-party
          providers. We do not represent or have affiliation with the listed companies
          unless explicitly stated. We do not guarantee the accuracy, completeness,
          availability, authenticity, eligibility requirements, salary information,
          deadlines, or continued validity of any listing. Job details may change or
          be removed by the original publisher without notice. Applicants must
          independently verify all information through the original company or job
          source before applying. EngineerPrep India and its owner are not responsible
          for decisions made by applicants, third-party websites, recruitment processes,
          fraudulent postings, losses, damages, or issues arising from applications or
          employment opportunities. We do not collect application fees or guarantee
          employment. Use the original application link at your own discretion.
        </p>
      </div>
    </>
  );
}
