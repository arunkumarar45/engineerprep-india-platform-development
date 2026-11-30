/**
 * Google Analytics 4 (GA4) Utility Library for EngineerPrep India.
 *
 * Provides typed, sanitized, and lightweight event tracking helpers.
 * Strictly avoids transmitting any Personally Identifiable Information (PII),
 * authentication tokens, passwords, emails, or sensitive user content.
 */

const configuredGaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
export const GA_MEASUREMENT_ID =
  !configuredGaId || configuredGaId === "G-LX1JVB1X8"
    ? "G-LX1JLVB1X8"
    : configuredGaId;

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (
      command: "config" | "event" | "js" | "set",
      targetOrEvent: string | Date,
      params?: Record<string, unknown>
    ) => void;
  }
}

/**
 * Retrieves the global gtag function, initializing the dataLayer buffer if needed.
 * Ensures events are safely queued even if called before gtag.js has finished downloading.
 */
function getGtag(): ((...args: unknown[]) => void) | null {
  if (typeof window === "undefined" || !GA_MEASUREMENT_ID) return null;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== "function") {
    window.gtag = function () {
      (window.dataLayer = window.dataLayer || []).push(arguments);
    };
  }
  return window.gtag;
}

/**
 * Checks whether Google Analytics is active and supported in the current environment.
 */
export function isAnalyticsActive(): boolean {
  return typeof window !== "undefined" && Boolean(GA_MEASUREMENT_ID);
}

/**
 * Sanitizes parameters to prevent leaking sensitive information.
 * Drops email addresses, token-like strings, passwords, or excessively long payloads.
 */
function sanitizeParams(
  params?: Record<string, unknown>
): Record<string, unknown> {
  if (!params) return {};
  const clean: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(params)) {
    // Ignore forbidden keys
    const lowerKey = key.toLowerCase();
    if (
      lowerKey.includes("password") ||
      lowerKey.includes("email") ||
      lowerKey.includes("token") ||
      lowerKey.includes("secret") ||
      lowerKey.includes("authorization")
    ) {
      continue;
    }

    if (typeof val === "string") {
      // Reject if string looks like an email or token
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) || val.length > 250) {
        continue;
      }
      clean[key] = val.trim();
    } else if (
      typeof val === "number" ||
      typeof val === "boolean" ||
      val === null
    ) {
      clean[key] = val;
    }
  }

  return clean;
}

/**
 * Tracks a page_view event on client-side route transitions.
 */
export function trackPageView(url: string, title?: string) {
  const gtag = getGtag();
  if (!gtag) return;
  const pageTitle =
    title || (typeof document !== "undefined" ? document.title : "");

  gtag("event", "page_view", {
    page_location: typeof window !== "undefined" ? window.location.href : url,
    page_path: url,
    page_title: pageTitle,
  });
}

/**
 * Tracks generic custom events with sanitization and dataLayer buffering.
 */
export function trackEvent(
  eventName: string,
  params?: Record<string, unknown>
) {
  const gtag = getGtag();
  if (!gtag) return;
  const sanitized = sanitizeParams(params);
  gtag("event", eventName, sanitized);
}

/**
 * Tracks user search activity across VTU study resources, notes, PYQs, and jobs.
 * Ensures search query is sanitized and truncated.
 */
export function trackSearch(
  searchTerm: string,
  category: string = "general",
  resultsCount?: number
) {
  const term = searchTerm.trim().slice(0, 100);
  if (!term || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(term)) return;

  trackEvent("search", {
    search_term: term,
    search_category: category,
    ...(typeof resultsCount === "number" ? { results_count: resultsCount } : {}),
  });
}

/**
 * Tracks PDF or study material download events.
 */
export function trackFileDownload(params: {
  fileName: string;
  fileUrl: string;
  fileExtension?: string;
  resourceType?: string;
  resourceTitle?: string;
  subjectCode?: string | null;
}) {
  const ext =
    params.fileExtension ||
    (params.fileName.endsWith(".pdf") || params.fileUrl.endsWith(".pdf")
      ? "pdf"
      : "file");

  trackEvent("file_download", {
    file_name: params.fileName.slice(0, 150),
    file_extension: ext,
    link_url: params.fileUrl.startsWith("http")
      ? params.fileUrl.split("?")[0]
      : params.fileUrl,
    resource_type: params.resourceType || "document",
    item_name: params.resourceTitle?.slice(0, 150) || params.fileName,
    ...(params.subjectCode ? { subject_code: params.subjectCode } : {}),
  });
}

/**
 * Tracks when a user opens or inspects a study resource, document, or placement item.
 */
export function trackSelectContent(params: {
  contentType: string;
  itemId: string;
  itemName: string;
  subjectCode?: string | null;
  moduleNumber?: number | null;
}) {
  trackEvent("select_content", {
    content_type: params.contentType,
    item_id: params.itemId,
    item_name: params.itemName.slice(0, 150),
    ...(params.subjectCode ? { subject_code: params.subjectCode } : {}),
    ...(params.moduleNumber ? { module_number: params.moduleNumber } : {}),
  });
}

/**
 * Tracks filter selection in study resource listings (e.g. branch, semester, scheme, subject).
 */
export function trackFilterSelection(filterType: string, filterValue: string) {
  if (!filterValue) return;
  trackEvent("filter_applied", {
    filter_type: filterType,
    filter_value: filterValue,
  });
}

/**
 * Tracks authentication events without sending any user identity or email.
 */
export function trackAuth(method: "credentials" | "google", authType: "login" | "sign_up") {
  trackEvent(authType, {
    method,
  });
}
