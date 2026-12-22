# Website Performance Report (Local Laboratory Measurements)

**Important Note**: Measurements below were captured in a local Windows development environment (`localhost:3000` -> `127.0.0.1:3001` MySQL) using headless Microsoft Edge Navigation Timing & `PerformanceObserver` (LCP / CLS). Localhost timings reflect uncached server-rendered development responses and **do not** represent production Core Web Vitals.

## Measured Route Timings (`1440×900`, Edge Headless)

| Route | TTFB (ms) | DOMContentLoaded (ms) | Load (ms) | LCP (ms) | CLS |
| --- | --- | --- | --- | --- | --- |
| `/` (Homepage) | 424 | 469 | 603 | 528 | `0` |
| `/businesses/fmcg-health-essentials` | 1122 | 1190 | 1320 | 1240 | `0` |
| `/shop/greenbae-nutri-mix` | 726 | 792 | 970 | 872 | `0` |
| `/cart` | 568 | 731 | 801 | 740 | `0` |
| `/checkout` (Buy Now) | 787 | — | 1093 | — | — |
| `/insights` | 616 | 717 | 770 | 728 | `0` |
| `/insights/preview-article-consortium-overview` | 605 | 697 | 775 | 720 | `0` |
| `/privacy-policy` | 729 | 961 | 1026 | 956 | `0` |

## Observations

- **Zero Layout Shift (`CLS = 0`)**: Fixed aspect-ratio containers (`16:10`, `16:9`), `next/image` `fill`/`sizes`, and `next/font/local` (`display: swap`) prevented cumulative layout shifts on all measured routes.
- **No Unnecessary Third-Party Connections**: `ArticleVideoEmbed` defers YouTube/Vimeo `iframe` loading until explicit user click, and Google Fonts are self-hosted via `localFont`.
- **Freshness vs Caching**: Commerce (`cart`, `checkout`, `orders`) and scheduled editorial/policy reads use `cache: "no-store"` with React `cache()` request deduplication so price, stock, and publication eligibility remain authoritative.
