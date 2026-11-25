"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bookmark, BookmarkCheck, ExternalLink } from "lucide-react";
import { Button, useToast } from "@/components/ui";

// Detect if a URL is a job portal (not the company's own site)
// So we can label the button accordingly
const JOB_PORTALS: Record<string, string> = {
  "remotive.com":   "Remotive",
  "remoteok.com":   "RemoteOK",
  "jobicy.com":     "Jobicy",
  "arbeitnow.com":  "Arbeitnow",
  "linkedin.com":   "LinkedIn",
  "naukri.com":     "Naukri",
  "indeed.com":     "Indeed",
  "greenhouse.io":  "Greenhouse",
  "lever.co":       "Lever",
  "instahyre.com":  "Instahyre",
  "unstop.com":     "Unstop",
  "internshala.com":"Internshala",
};

function getApplyLabel(url: string | null | undefined): string {
  if (!url) return "Apply Now";
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");
    for (const [domain, label] of Object.entries(JOB_PORTALS)) {
      if (hostname.includes(domain)) return `Apply on ${label}`;
    }
  } catch {
    // ignore malformed URLs
  }
  return "Apply on Company Site";
}

export function JobApplyButton({
  jobId,
  jobTitle,
  isSaved,
  isLoggedIn,
  applicationUrl,
  sourceUrl,
}: {
  jobId: string;
  jobTitle: string;
  companyName: string;
  isSaved: boolean;
  isLoggedIn: boolean;
  applicationUrl: string | null;
  sourceUrl?: string | null;
  isAggregated?: boolean;
}) {
  const router = useRouter();
  const { push } = useToast();
  const [saved, setSaved] = useState(isSaved);
  const [saving, setSaving] = useState(false);

  async function toggleSave() {
    if (!isLoggedIn) {
      router.push(`/login?next=/jobs/${jobId}`);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/jobs/save/${jobId}`, { method: "POST" });
      const json = await res.json();
      if (res.ok) {
        setSaved(Boolean(json.data?.saved));
        push({
          title: json.data?.saved ? "Job saved" : "Removed from saved jobs",
          description: jobTitle,
          tone: json.data?.saved ? "success" : "info",
        });
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  // Always open the company / portal link — never show an in-app form.
  // Priority: sourceUrl (direct listing) > applicationUrl (company careers page)
  const applyUrl = sourceUrl || applicationUrl;
  const applyLabel = getApplyLabel(applyUrl);

  return (
    <>
      {applyUrl ? (
        <a
          href={applyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9.5 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-bold text-white transition-colors hover:bg-brand-600 active:scale-[0.98]"
        >
          <ExternalLink className="size-4" /> {applyLabel}
        </a>
      ) : (
        // Fallback: no link stored — show disabled button
        <span className="inline-flex h-9.5 cursor-not-allowed items-center gap-2 rounded-lg bg-ink-200 px-4 text-sm font-bold text-ink-500">
          <ExternalLink className="size-4" /> Application link coming soon
        </span>
      )}

      <Button
        variant="outline"
        onClick={toggleSave}
        loading={saving}
        aria-label={saved ? "Remove from saved jobs" : "Save job"}
      >
        {saved ? (
          <BookmarkCheck className="size-4 text-brand-500" />
        ) : (
          <Bookmark className="size-4" />
        )}
        {saved ? "Saved" : "Save Job"}
      </Button>
    </>
  );
}
