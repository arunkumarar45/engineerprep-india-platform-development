import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import {
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  MapPin,
  Share2,
  Users,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/layout";
import { Badge, Button, Card } from "@/components/ui";
import { JobApplyButton } from "./JobApplyButton";
import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { getOpportunity, getSavedOpportunityIds } from "@/lib/queries";
import { getSessionUser } from "@/lib/auth";
import { daysUntil, formatDate, formatSalary, jsonArray, isValidHttpUrl, getApplyLabel } from "@/lib/utils";
import { BreadcrumbsJsonLd, JobPostingJsonLd } from "@/components/seo/JsonLd";
import { absoluteUrl } from "@/lib/site-config";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "responsibilities", label: "Responsibilities" },
  { id: "eligibility", label: "Eligibility" },
  { id: "process", label: "Hiring Process" },
  { id: "company", label: "About Company" },
];

// Companies known for Group Discussion rounds
const GD_COMPANIES = [
  "tcs","wipro","infosys","cognizant","capgemini","hcl","tech mahindra",
  "accenture","ibm","mindtree","hexaware","mphasis","ltimindtree",
  "l&t","larsen","toubro","persistent","birlasoft","mphasis","niit",
];

function hasGDRound(companyName: string | null | undefined): boolean {
  if (!companyName) return false;
  const lower = companyName.toLowerCase();
  return GD_COMPANIES.some((c) => lower.includes(c));
}

// Extract bullet-style responsibilities from a plain-text description
function extractResponsibilities(description: string | null | undefined): string[] {
  if (!description) return [];
  const lines = description
    .split(/[\n•\-\*]+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 20 && l.length < 300);
  return lines.slice(0, 6);
}

// Default hiring process for aggregated remote/fresher roles
const DEFAULT_HIRING_PROCESS = [
  "Online Application",
  "Resume Screening",
  "Online Assessment / Technical Test",
  "Technical Interview (1–2 rounds)",
  "HR Interview",
  "Offer Letter",
];

interface PageProps {
  params: Promise<{ jobId: string }>;
}

function isJobIndexable(job: {
  status: string;
  applicationDeadline: Date | string | null;
  isAggregated: boolean | null;
  verificationStatus: string | null;
}) {
  const isExpired = Boolean(
    job.applicationDeadline &&
      new Date(job.applicationDeadline).getTime() < Date.now(),
  );
  const isVerifiedPublic =
    !job.isAggregated || job.verificationStatus === "VERIFIED";
  return job.status === "OPEN" && !isExpired && isVerifiedPublic;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { jobId } = await params;
  const job = await getOpportunity(jobId);
  if (!job) return {};

  const title = `${job.title} at ${job.companyName ?? "Company"}`;
  const description =
    job.description?.trim().slice(0, 160) ||
    `Apply for ${job.title} hiring at ${job.companyName ?? "Company"} (${job.location || "India"}). Check eligibility, salary, skills, and application details on EngineerPrep India.`;

  if (!isJobIndexable(job)) {
    return {
      title: `${title} | Fresher Jobs & Internships`,
      description,
      robots: { index: false, follow: true },
    };
  }

  const canonicalUrl = absoluteUrl(`/jobs/${job.id}`);

  return {
    title: `${title} | Fresher Jobs & Internships`,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: `${title} | EngineerPrep India`,
      description,
      url: canonicalUrl,
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | EngineerPrep India`,
      description,
    },
  };
}

export default async function JobDetailPage({ params }: PageProps) {
  const { jobId } = await params;
  const job = await getOpportunity(jobId);
  if (!job) notFound();
  if (job.isAggregated && job.verificationStatus !== "VERIFIED") notFound();

  const indexable = isJobIndexable(job);

  const user = await getSessionUser();
  const saved = user ? await getSavedOpportunityIds(user.id) : new Set<string>();
  const isSaved = saved.has(job.id);
  const left = daysUntil(job.applicationDeadline);

  const responsibilities = jsonArray<string>(job.responsibilities);
  const eligibility = jsonArray<string>(job.eligibility);
  const hiringProcess = jsonArray<string>(job.hiringProcess);
  const skills = jsonArray<string>(job.requiredSkills);
  const branches = jsonArray<string>(job.branchEligibility);
  const tags = jsonArray<string>((job as any).tags);

  // For aggregated jobs: derive responsibilities from description if none stored
  const displayResponsibilities =
    responsibilities.length > 0
      ? responsibilities
      : (job as any).isAggregated
        ? extractResponsibilities(job.description)
        : [];

  // Use stored hiring process if available; fall back to default for all jobs
  const displayHiringProcess =
    hiringProcess.length > 0
      ? hiringProcess
      : DEFAULT_HIRING_PROCESS;

  // Company logo: real image > Google favicon > coloured initials
  const companyWebsite = (job as any).companyWebsite as string | null | undefined;
  const logoUrl = (job as any).logoUrl as string | null | undefined;
  const faviconDomain = companyWebsite
    ? (() => { try { return new URL(companyWebsite).hostname; } catch { return null; } })()
    : null;
  const faviconUrl = faviconDomain
    ? `https://www.google.com/s2/favicons?sz=64&domain=${faviconDomain}`
    : null;
  const logoImg = logoUrl || faviconUrl;

  // Apply URL: for all jobs redirect directly to company/portal
  const sourceUrl = (job as any).sourceUrl as string | null | undefined;
  const validAppUrl = isValidHttpUrl(job.applicationUrl) ? job.applicationUrl.trim() : null;
  const validSrcUrl = isValidHttpUrl(sourceUrl) ? sourceUrl.trim() : null;
  const applyUrl = validAppUrl || validSrcUrl;
  const applyLabel = getApplyLabel(applyUrl);
  const isAggregated = Boolean((job as any).isAggregated);
  const hasGD = hasGDRound(job.companyName);

  return (
    <>
      <BreadcrumbsJsonLd
        items={[
          { name: "Home", url: "/" },
          { name: "Jobs & Internships", url: "/jobs" },
          { name: `${job.title} at ${job.companyName ?? "Company"}`, url: `/jobs/${job.id}` },
        ]}
      />
      {indexable && (
        <JobPostingJsonLd
          title={job.title}
          description={job.description || `${job.title} at ${job.companyName ?? "Company"}`}
          companyName={job.companyName ?? "Company"}
          location={job.location}
          datePosted={job.postedAt ? new Date(job.postedAt).toISOString() : new Date().toISOString()}
          validThrough={job.applicationDeadline ? new Date(job.applicationDeadline).toISOString() : undefined}
          employmentType={job.type === "INTERNSHIP" ? "INTERN" : "FULL_TIME"}
          url={`/jobs/${job.id}`}
        />
      )}
      <PageHeader
        breadcrumb={[
          { label: "Jobs", href: "/jobs" },
          { label: job.title },
        ]}
        title={job.title}
        subtitle={`${job.companyName ?? "Company"} · ${job.location}`}
        actions={
          <JobApplyButton
            jobId={job.id}
            jobTitle={job.title}
            companyName={job.companyName ?? ""}
            isSaved={isSaved}
            isLoggedIn={Boolean(user)}
            applicationUrl={job.applicationUrl}
            sourceUrl={sourceUrl}
            isAggregated={isAggregated}
          />
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-5">
          {/* Header card */}
          <Card className="p-5">
            <div className="flex flex-wrap items-start gap-4">
              {/* Company logo */}
              <CompanyLogo
                logoUrl={logoImg}
                companyName={job.companyName}
                logoText={job.companyLogoText}
                logoColor={job.companyLogoColor}
                size="lg"
              />

              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-extrabold text-ink-900">{job.title}</h2>
                <p className="text-sm font-semibold text-ink-500">{job.companyName}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <Badge tone="dark">
                    {job.opportunityType === "OFF_CAMPUS"
                      ? "Off-Campus"
                      : job.opportunityType === "JOB"
                        ? "Job"
                        : "Internship"}
                  </Badge>
                  <Badge tone="neutral">{job.workMode}</Badge>
                  <Badge tone="neutral">
                    <MapPin className="size-3" /> {job.location}
                  </Badge>
                  {job.graduationBatch && (
                    <Badge tone="neutral">
                      <GraduationCap className="size-3" /> {job.graduationBatch} batch
                    </Badge>
                  )}
                  {left !== null && (
                    <Badge tone={left <= 3 ? "error" : "brand"}>
                      <CalendarClock className="size-3" />
                      {left <= 0
                        ? "Applications closed"
                        : `${left} day${left === 1 ? "" : "s"} left`}
                    </Badge>
                  )}
                  {/* GD (Group Discussion) badge */}
                  {hasGD && (
                    <Badge tone="info">
                      <Users className="size-3" /> GD Round
                    </Badge>
                  )}
              {isAggregated && (
                <Badge tone="neutral" className="text-[0.65rem]">
                  Aggregated listing
                </Badge>
              )}
                </div>

                {/* Extra tags from aggregator */}
                {tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-navy-900/5 px-2 py-0.5 text-[0.65rem] font-semibold text-ink-700"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
              <Button variant="outline" size="sm">
                <Share2 className="size-3.5" /> Share Job
              </Button>
              <Link
                href="/jobs"
                className="inline-flex h-8 items-center rounded-lg border border-line px-3 text-xs font-bold text-ink-900 hover:border-brand-300 hover:text-brand-600"
              >
                <Briefcase className="size-3.5" /> Browse more
              </Link>
              {/* Show apply link for ALL jobs — not just aggregated */}
              {applyUrl && (
                <a
                  href={applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 text-xs font-bold text-brand-700 hover:bg-brand-100"
                >
                  <ExternalLink className="size-3.5" /> {applyLabel}
                </a>
              )}
            </div>
          </Card>

          {/* Tabs */}
          <div className="epi-scroll-x flex gap-1 border-b border-line">
            {TABS.map((tab) => (
              <a
                key={tab.id}
                href={`#${tab.id}`}
                className="-mb-px shrink-0 border-b-2 border-transparent px-3.5 py-2.5 text-sm font-semibold text-ink-500 hover:text-ink-900"
              >
                {tab.label}
              </a>
            ))}
          </div>

          <section id="overview" className="epi-card p-5">
            <h3 className="text-sm font-bold text-ink-900">Role overview</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-700">
              {job.description}
            </p>
          </section>

          {displayResponsibilities.length > 0 && (
            <section id="responsibilities" className="epi-card p-5">
              <h3 className="text-sm font-bold text-ink-900">Key responsibilities</h3>
              <ul className="mt-2.5 space-y-2">
                {displayResponsibilities.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-sm text-ink-700"
                  >
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-500" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {eligibility.length > 0 && (
            <section id="eligibility" className="epi-card p-5">
              <h3 className="text-sm font-bold text-ink-900">Eligibility</h3>
              <ul className="mt-2.5 space-y-2">
                {eligibility.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-sm text-ink-700"
                  >
                    <GraduationCap className="mt-0.5 size-4 shrink-0 text-success-500" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {displayHiringProcess.length > 0 && (
            <section id="process" className="epi-card p-5">
              <h3 className="text-sm font-bold text-ink-900">Hiring process</h3>
              {hiringProcess.length === 0 && (
                <p className="mt-1 text-xs text-ink-500">
                  Typical hiring stages for this type of role. Check the company&apos;s careers page for exact details.
                </p>
              )}
              <ol className="mt-2.5 space-y-2">
                {displayHiringProcess.map((item, index) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-ink-700"
                  >
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand-50 text-[0.65rem] font-bold text-brand-600">
                      {index + 1}
                    </span>
                    {item}
                    {/* Flag GD step */}
                    {hasGD && item.toLowerCase().includes("interview") && index === 2 && (
                      <Badge tone="info" className="ml-auto shrink-0 text-[0.6rem]">
                        <Users className="size-3" /> + GD
                      </Badge>
                    )}
                  </li>
                ))}
              </ol>
              {hasGD && (
                <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-800">
                  <strong>🗣 Group Discussion Round:</strong> {job.companyName} typically includes a Group Discussion (GD) round to evaluate communication, teamwork, and logical reasoning skills. Practice GD topics before applying.
                </div>
              )}
            </section>
          )}

          <section id="company" className="epi-card p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900">
              <Building2 className="size-4 text-brand-500" /> About {job.companyName}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-700">
              {job.companyAbout ??
                "Company details will be added by our team soon."}
            </p>
            {job.companyWebsite && (
              <a
                href={job.companyWebsite}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-block text-xs font-bold text-brand-600 hover:underline"
              >
                Visit website →
              </a>
            )}
          </section>

          {/* Apply notice — shown for ALL jobs */}
          {applyUrl && (
            <div className="rounded-lg border border-brand-100 bg-brand-50 p-4 text-sm text-brand-800">
              <p className="font-semibold">🔗 Apply Directly on the Company / Portal</p>
              <p className="mt-1 text-xs text-brand-700">
                Clicking <strong>Apply</strong> will open the official application page in a new tab.
                Your application goes <strong>directly to the company</strong> — EngineerPrep India does
                not collect, store, or forward any personal information you submit.
              </p>
              <a
                href={applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-xs font-bold text-white hover:bg-brand-600"
              >
                <ExternalLink className="size-3.5" /> {applyLabel} →
              </a>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-4">
          <Card className="p-5">
            <h3 className="text-sm font-bold text-ink-900">Application details</h3>
            <dl className="mt-3.5 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="inline-flex items-center gap-1.5 text-ink-500">
                  <Wallet className="size-3.5" />
                  {job.opportunityType === "JOB" ? "Salary" : "Stipend"}
                </dt>
                <dd className="text-right font-bold text-ink-900">
                  {formatSalary(job.salaryMin, job.salaryMax, job.stipend)}
                </dd>
              </div>
              {job.duration && (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-ink-500">Duration</dt>
                  <dd className="text-right font-bold text-ink-900">
                    {job.duration}
                  </dd>
                </div>
              )}
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink-500">Application deadline</dt>
                <dd className="text-right font-bold text-ink-900">
                  {formatDate(job.applicationDeadline)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink-500">Work mode</dt>
                <dd className="text-right font-bold text-ink-900">
                  {job.workMode}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink-500">Batch</dt>
                <dd className="text-right font-bold text-ink-900">
                  {job.graduationBatch ?? "Any"}
                </dd>
              </div>
            </dl>
          </Card>

          {hasGD && (
            <Card className="border-blue-100 bg-blue-50 p-4">
              <h3 className="flex items-center gap-2 text-sm font-bold text-blue-900">
                <Users className="size-4" /> GD Round
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-blue-800">
                {job.companyName} includes a <strong>Group Discussion</strong> round. Prepare by practising current affairs, tech topics, and structured arguments.
              </p>
              <Link
                href="/placements"
                className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white hover:bg-blue-700"
              >
                GD Preparation Tips →
              </Link>
            </Card>
          )}

          {branches.length > 0 && (
            <Card className="p-5">
              <h3 className="text-sm font-bold text-ink-900">Eligible branches</h3>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {branches.map((branch) => (
                  <span
                    key={branch}
                    className="rounded-md bg-navy-900/5 px-2 py-0.5 text-[0.68rem] font-semibold text-ink-700"
                  >
                    {branch}
                  </span>
                ))}
              </div>
            </Card>
          )}

          {skills.length > 0 && (
            <Card className="p-5">
              <h3 className="text-sm font-bold text-ink-900">Required skills</h3>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {skills.map((skill) => (
                  <Badge key={skill} tone="brand">
                    {skill}
                  </Badge>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-5">
            <h3 className="text-sm font-bold text-ink-900">Save this role</h3>
            <p className="mt-1.5 text-xs text-ink-500">
              Bookmark to revisit later from Saved Jobs.
            </p>
            <div className="mt-3">
              {isSaved ? (
                <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 text-xs font-bold text-brand-600">
                  <BookmarkCheck className="size-3.5" /> Saved
                </span>
              ) : (
                <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-bold text-ink-700">
                  <Bookmark className="size-3.5" /> Not saved
                </span>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}

