import type { MetadataRoute } from "next";
import { siteConfig, absoluteUrl } from "@/lib/site-config";
import {
  getDsaSheets,
  getDsaPatterns,
  getRoadmaps,
  getMockTests,
  getOpportunities,
  getPublishedResourcesForSitemap,
  getResourceStats,
} from "@/lib/queries";

// Sitemap is generated on demand/revalidated periodically so newly published resources & closed jobs stay accurate.
export const revalidate = 3600; // 1 hour

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Fetch dynamic inventory first so empty resource categories and expired jobs are excluded cleanly
  const [sheets, patterns, roadmaps, mockTests, jobs, resources, stats] =
    await Promise.all([
      getDsaSheets().catch(() => []),
      getDsaPatterns().catch(() => []),
      getRoadmaps().catch(() => []),
      getMockTests().catch(() => []),
      getOpportunities({ excludeExpired: true }).catch(() => []),
      getPublishedResourcesForSitemap().catch(() => []),
      getResourceStats().catch(() => ({} as Record<string, number>)),
    ]);

  // Static core routes (omit synthetic lastModified dates where content updates are not DB-timestamped)
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: siteConfig.url,
      changeFrequency: "daily",
      priority: 1.0,
    },
    // VTU Hub & populated sections
    {
      url: absoluteUrl("/vtu"),
      changeFrequency: "daily",
      priority: 0.95,
    },
    ...(stats.NOTES > 0
      ? [
          {
            url: absoluteUrl("/vtu/notes"),
            changeFrequency: "daily" as const,
            priority: 0.95,
          },
        ]
      : []),
    ...(stats.QUESTION_PAPER > 0
      ? [
          {
            url: absoluteUrl("/vtu/question-papers"),
            changeFrequency: "weekly" as const,
            priority: 0.95,
          },
        ]
      : []),
    ...(stats.SYLLABUS > 0
      ? [
          {
            url: absoluteUrl("/vtu/syllabus"),
            changeFrequency: "weekly" as const,
            priority: 0.9,
          },
        ]
      : []),
    {
      url: absoluteUrl("/vtu/resources"),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: absoluteUrl("/vtu/updates"),
      changeFrequency: "daily",
      priority: 0.85,
    },
    ...(stats.LAB_MANUAL > 0
      ? [
          {
            url: absoluteUrl("/vtu/lab-manuals"),
            changeFrequency: "weekly" as const,
            priority: 0.8,
          },
        ]
      : []),
    ...(stats.ASSIGNMENT > 0
      ? [
          {
            url: absoluteUrl("/vtu/assignments"),
            changeFrequency: "weekly" as const,
            priority: 0.8,
          },
        ]
      : []),
    // Placements Hub & Sections
    {
      url: absoluteUrl("/placements"),
      changeFrequency: "daily",
      priority: 0.95,
    },
    {
      url: absoluteUrl("/placements/dsa-sheets"),
      changeFrequency: "daily",
      priority: 0.95,
    },
    {
      url: absoluteUrl("/placements/dsa-patterns"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: absoluteUrl("/placements/roadmaps"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: absoluteUrl("/placements/sql"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: absoluteUrl("/placements/technical-subjects"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: absoluteUrl("/placements/aptitude"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: absoluteUrl("/placements/mock-tests"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: absoluteUrl("/placements/company-preparation"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: absoluteUrl("/placements/interview-questions"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: absoluteUrl("/placements/system-design"),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: absoluteUrl("/placements/dsa-playlists"),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: absoluteUrl("/placements/challenge"),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    // Resume Builder Tool
    {
      url: absoluteUrl("/resume"),
      changeFrequency: "monthly",
      priority: 0.85,
    },
    // Jobs
    {
      url: absoluteUrl("/jobs"),
      changeFrequency: "daily",
      priority: 0.9,
    },
    // Informational & Legal
    {
      url: absoluteUrl("/about"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: absoluteUrl("/contact"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: absoluteUrl("/privacy-policy"),
      changeFrequency: "yearly",
      priority: 0.5,
    },
    {
      url: absoluteUrl("/terms"),
      changeFrequency: "yearly",
      priority: 0.5,
    },
  ];

  const dynamicSheets: MetadataRoute.Sitemap = sheets.map((sheet) => ({
    url: absoluteUrl(`/placements/dsa-sheets/${sheet.slug}`),
    ...(sheet.updatedAt ? { lastModified: new Date(sheet.updatedAt) } : {}),
    changeFrequency: "weekly",
    priority: 0.9,
  }));

  const dynamicPatterns: MetadataRoute.Sitemap = patterns.map((p) => ({
    url: absoluteUrl(`/placements/dsa-patterns/${p.slug}`),
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  const dynamicRoadmaps: MetadataRoute.Sitemap = roadmaps.map((r) => ({
    url: absoluteUrl(`/placements/roadmaps/${r.slug}`),
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  const dynamicMockTests: MetadataRoute.Sitemap = mockTests.map((t) => ({
    url: absoluteUrl(`/placements/mock-tests/${t.id}`),
    ...(t.createdAt ? { lastModified: new Date(t.createdAt) } : {}),
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  const dynamicJobs: MetadataRoute.Sitemap = jobs.map((j) => ({
    url: absoluteUrl(`/jobs/${j.id}`),
    ...((j as { lastVerifiedAt?: Date | string | null }).lastVerifiedAt || j.postedAt
      ? {
          lastModified: new Date(
            ((j as { lastVerifiedAt?: Date | string | null }).lastVerifiedAt ?? j.postedAt) as Date | string,
          ),
        }
      : {}),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const dynamicResources: MetadataRoute.Sitemap = resources.map((r) => ({
    url: absoluteUrl(`/vtu/view/${r.id}`),
    ...(r.updatedAt || r.createdAt
      ? { lastModified: new Date((r.updatedAt ?? r.createdAt) as Date | string) }
      : {}),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [
    ...staticRoutes,
    ...dynamicSheets,
    ...dynamicPatterns,
    ...dynamicRoadmaps,
    ...dynamicMockTests,
    ...dynamicJobs,
    ...dynamicResources,
  ];
}

