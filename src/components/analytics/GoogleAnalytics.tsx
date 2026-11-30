"use client";

import { useEffect, useRef, Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { GA_MEASUREMENT_ID, trackPageView } from "@/lib/analytics";

/**
 * Route listener that reports page views on Next.js client-side navigations.
 * Skips the very first render because gtag('config', ID) automatically fires
 * the initial page_view event on page load.
 */
function AnalyticsNavigationTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isInitialMount = useRef(true);
  const lastTrackedUrl = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname) return;
    const query = searchParams?.toString();
    const currentUrl = query ? `${pathname}?${query}` : pathname;

    // On initial mount, gtag('config') already records the landing page view.
    if (isInitialMount.current) {
      isInitialMount.current = false;
      lastTrackedUrl.current = currentUrl;
      return;
    }

    if (lastTrackedUrl.current === currentUrl) {
      return;
    }

    lastTrackedUrl.current = currentUrl;
    trackPageView(currentUrl);
  }, [pathname, searchParams]);

  return null;
}

/**
 * Google Analytics 4 (GA4) Tag Manager script injector.
 * Follows the official Google & Next.js architecture:
 * 1. Initializes window.dataLayer and window.gtag command queue.
 * 2. Fires gtag('config', GA_MEASUREMENT_ID) for immediate initial pageview.
 * 3. Loads gtag.js asynchronously with strategy="afterInteractive".
 * 4. Listens for subsequent client-side App Router navigations.
 */
export function GoogleAnalytics() {
  if (!GA_MEASUREMENT_ID) {
    return null;
  }

  return (
    <>
      <Script
        id="google-analytics-init"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            window.dataLayer = window.dataLayer || [];
            window.gtag = function(){ (window.dataLayer = window.dataLayer || []).push(arguments); };
            window.gtag('js', new Date());
            window.gtag('config', '${GA_MEASUREMENT_ID}', {
              page_path: window.location.pathname,
              page_location: window.location.href,
              page_title: document.title,
              anonymize_ip: true
            });
          `,
        }}
      />
      <Script
        id="google-analytics-script"
        strategy="afterInteractive"
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
      />
      <Suspense fallback={null}>
        <AnalyticsNavigationTracker />
      </Suspense>
    </>
  );
}
