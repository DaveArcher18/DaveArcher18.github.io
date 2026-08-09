# GitHub Pages delivery and quality baseline

**Resolved:** 2026-08-09  
**Repository:** [`DaveArcher18/DaveArcher18.github.io`](https://github.com/DaveArcher18/DaveArcher18.github.io)  
**Production evidence:** `main` at [`fa4c836a`](https://github.com/DaveArcher18/DaveArcher18.github.io/commit/fa4c836af08a7bf501ecce4dd0553c5b68b13d78)  
**Candidate evidence:** `build/vestibule-v1` at [`a241d0cc`](https://github.com/DaveArcher18/DaveArcher18.github.io/tree/a241d0cc)

## Decision

Keep GitHub Pages and the `https://davearcher18.github.io/` address. Keep the site usable as plain static HTML/CSS/JavaScript with no client-side rendering requirement. Before the candidate replaces production, add a repository-owned quality workflow, make that workflow a required check on `main`, make the browser server hermetic, and meet the accessibility/performance/SEO gates below.

The current Pages delivery mechanism is adequate for this small static site; a custom deployment pipeline is not yet justified. Add `.nojekyll` when the candidate is prepared for release so the declared raw-static model and the production server agree. GitHub documents that branch publishing otherwise uses Jekyll by default and that `.nojekyll` bypasses it ([creating a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)). Reconsider a custom Pages workflow only if the site later needs a generated or deliberately curated deployment artifact.

## What is actually live

These are verified production facts, not recommendations:

- The repository is public and is a GitHub user site. Pages reports `status: built`, `build_type: legacy`, source `main` at `/`, no custom domain, no custom 404 page, and HTTPS enforcement enabled ([live Pages API response](https://api.github.com/repos/DaveArcher18/DaveArcher18.github.io/pages); field meanings are defined by the [GitHub Pages REST API](https://docs.github.com/en/rest/pages/pages)). GitHub supports branch-root publication and republishes when that source changes ([publishing-source documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)).
- The latest Pages build completed successfully for `fa4c836af08a7bf501ecce4dd0553c5b68b13d78` on 2026-06-20 ([deployment run](https://github.com/DaveArcher18/DaveArcher18.github.io/actions/runs/27863778921)). A byte-for-byte SHA-256 comparison on 2026-08-09 confirmed that the live homepage equals `origin/main:index.html`.
- `http://davearcher18.github.io/` redirects permanently to HTTPS. The HTTPS response includes HSTS and a ten-minute cache lifetime. This agrees with GitHub's HTTPS behavior for `github.io` sites ([GitHub HTTPS documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https)).
- `build/vestibule-v1` is **not** deployed. The live page is still the older “AI engineering with a clear, human touch” homepage from `main`.
- There are no repository-authored files under `.github/workflows/`. The only workflow returned by GitHub is the platform-managed `pages-build-deployment`; it deploys but does not run the repository's unit or browser tests.
- `main` is not protected. Consequently a push to `main` can publish without a required test or review. GitHub branch protection can require status checks and prevent force-push/deletion hazards ([protected-branch documentation](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)).

## Candidate branch: verified quality

The candidate remains a static site. Its production path consists of HTML, CSS, ES modules, images and PDFs; `package.json` is private and its sole dependency is Playwright for development tests ([package](https://github.com/DaveArcher18/DaveArcher18.github.io/blob/a241d0cc/package.json), [browser configuration](https://github.com/DaveArcher18/DaveArcher18.github.io/blob/a241d0cc/playwright.config.mjs)).

### Test result

On 2026-08-09, using Node 26.6.0 and Playwright 1.61.1:

- **45/45 Node tests passed.** They cover deterministic guilloché geometry, pattern differentiation, Cape Town civil/solar time, and the hero-intensity state model.
- **39/39 Chromium end-to-end tests passed** when the worktree was served from an isolated loopback port. They cover named desktop/mobile/short-landscape layouts; horizontal overflow; console errors through load, resize and scroll; pointer and keyboard behavior; real link destinations and tab order; reduced motion; all study controls; image loading; and no-JavaScript behavior.
- The candidate homepage, Mathematics shell, AI shell and guilloché study retain essential content and navigation without JavaScript. The canvas has a static SVG fallback; enhancement-only controls remain hidden until JavaScript makes them functional ([no-JS tests](https://github.com/DaveArcher18/DaveArcher18.github.io/blob/a241d0cc/tests/no-js.spec.mjs), [study tests](https://github.com/DaveArcher18/DaveArcher18.github.io/blob/a241d0cc/tests/study-page.spec.mjs)).
- The checked-in Playwright project tests only Chromium. This is evidence for Chromium, not a claim of Firefox, Safari or WCAG conformance. Playwright supports Chromium, Firefox and WebKit projects ([official browser documentation](https://playwright.dev/docs/browsers)).

### Hermetic-server defect

The stock test configuration hard-codes port `4173` and sets `reuseExistingServer: true`. During this audit an unrelated Python server already owned that port, so the initial `npm test` silently tested the wrong document root and reported 29 product failures. Moving the unchanged suite to an unused port produced 39/39 passes.

This is a genuine automation hazard: it can cause both false failures and false passes. Before CI becomes a required check, make the port configurable, set `reuseExistingServer: false` in CI, and have the health check prove that it is serving this checkout (for example, a branch-specific marker or expected homepage title), not merely that some process returns HTTP 200.

## Measured gaps

### Accessibility

A single Lighthouse 13.0.3 mobile lab run gave:

| Target | Accessibility score | Verified issue |
|---|---:|---|
| Live `main` | 95 | Orange eyebrow/card-kicker text measured 2.64:1 or 2.83:1 against its background, below the audit's 4.5:1 requirement. |
| Candidate `a241d0cc` on loopback | 100 | No automated Lighthouse accessibility failure in that run. |

The candidate also has visible `:focus-visible` styling, semantic links/buttons, descriptive image alternatives, a reduced-motion path and keyboard tests. These are useful checks, but an automated score is not conformance. W3C says tools cannot check every accessibility aspect and human judgment is required ([WAI evaluation guidance](https://www.w3.org/WAI/test-evaluate/tools/selecting/)). Use WCAG 2.2 Level AA as the release target; W3C recommends using the latest WCAG version and defines A/AA/AAA as the conformance levels ([WCAG overview](https://www.w3.org/WAI/standards-guidelines/wcag/)).

### Performance

One Lighthouse 13.0.3 default mobile lab run per target produced:

| Target | Performance | FCP | LCP | TBT | CLS | Speed Index |
|---|---:|---:|---:|---:|---:|---:|
| Live `main` | 81 | 3.4 s | 3.4 s | 0 ms | 0 | 5.3 s |
| Candidate `a241d0cc` on loopback | 82 | 3.3 s | 3.3 s | 0 ms | 0 | 5.6 s |

The candidate audit identified render-blocking Google Fonts CSS and the first-party stylesheet, with estimated savings of about 1.94 seconds, plus unminified/unused CSS and JavaScript opportunities. Its first-load first-party source is roughly 9 KiB HTML, 20 KiB CSS and 68 KiB JavaScript before transfer compression.

These are diagnostic snapshots, not field experience. Google explicitly distinguishes Lighthouse lab data from real-user Core Web Vitals and advises using both ([Core Web Vitals tools](https://web.dev/articles/vitals-tools)). No repository instrumentation, RUM dataset or performance CI currently exists. Google's “good” field thresholds are LCP at most 2.5 seconds, INP at most 200 ms and CLS at most 0.1 at the 75th percentile ([threshold definitions](https://web.dev/articles/defining-core-web-vitals-thresholds)). Lighthouse labels 90–100 “good” ([scoring documentation](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)); both current snapshots fall below that proposed lab gate.

### SEO and discovery

Verified strengths:

- Every candidate public HTML page has `lang="en"`, a unique `<title>`, a meta description, Open Graph title/description/type, a viewport declaration, one visible `h1`, and crawlable HTML links.
- Both live and candidate pages scored 100 in the Lighthouse SEO category in the single lab runs.
- Production `main` contains `Person` JSON-LD; the legacy essay contains `Article` JSON-LD.

Verified omissions:

- The candidate homepage drops the production `Person` JSON-LD.
- No page supplies a self-referential canonical URL, `og:url`, or `og:image`.
- The repository has no `robots.txt`, `sitemap.xml`, or custom `404.html`; GitHub confirms `custom_404: false`.

Google says compelling content, descriptive titles/headings and useful links matter most, and it may use the title element and meta description for results ([SEO starter guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)). It recommends a self-referential canonical URL ([canonical guidance](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)). A sitemap is optional for a small, comprehensively linked site of this size, although it can still help discovery ([sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview)).

## Required review gates

These are recommendations to enforce, not claims about current behavior.

| Area | Required before merge to `main` | Required before a public release |
|---|---|---|
| Delivery | Repository-owned `quality` workflow runs `npm ci`, unit tests and browser tests; hermetic server; unique check name. Protect `main` and require the check. | Pages build succeeds for the intended SHA; HTTPS URL returns 200; HTTP redirects to HTTPS; critical routes and assets smoke-test successfully. |
| Browser | Full existing Chromium suite passes. Add Firefox and WebKit smoke projects for loading, navigation, keyboard operation, no-JS fallback, reduced motion and overflow. | Manual current Safari/iPhone and one Chromium/Android pass for the expressive front door and guilloché interaction. Do not infer branded Safari support solely from Playwright WebKit. |
| Accessibility | Zero known WCAG 2.2 A/AA automated violations on every public template; keyboard order and visible focus; reduced motion; descriptive alternatives; 320 px reflow without horizontal content loss. | Knowledgeable human WCAG review, including contrast, 200%/400% zoom and reflow, screen-reader landmarks/names, focus visibility, target size, motion and meaning without color. |
| Performance | Lighthouse CI mobile performance score **at least 90** on the homepage and each materially different front-door type, using pinned versions and repeatable settings. Avoid asserting field CWV from lab results. | If field data exists, meet p75 LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1. Until traffic is sufficient, review the repeated lab distribution and eliminate the known font/CSS render-blocking regression. |
| SEO | Each indexable page has a unique title/description, one clear `h1`, valid language, absolute self-canonical, crawlable internal links and appropriate Open Graph fields. Restore consistent `Person` identity data on the biography-led homepage and validate structured data. | Verify canonical production URLs, social preview image, public 404 behavior, and Search Console/URL Inspection after launch. Add a sitemap when the content graph grows or when image/PDF discovery is intentional. |
| No JavaScript | Preserve the existing no-JS tests. Identity, biography, navigation, contact and artifact links must remain HTML; canvas/rotation is enhancement. No dead controls when scripts fail. | Disable JavaScript in a real browser and complete the primary reading/navigation journey, including every front-door fallback. |

## Minimal implementation sequence

1. Fix the Playwright server-root hazard and add Firefox/WebKit smoke projects.
2. Add a GitHub Actions `quality` workflow with pinned runtime/dependency installation and the required checks above.
3. Protect `main` so `quality` must pass before merge; keep the platform Pages deployment after merge.
4. Add `.nojekyll`, canonical/OG identity metadata, the homepage identity JSON-LD and a custom `404.html` as part of the release branch.
5. Remove the render-blocking font/CSS bottleneck, then establish pinned Lighthouse CI at 90+.
6. Run the human accessibility and real-device release review, merge, wait for the Pages build, and smoke-test the deployed SHA.

This closes the research question: GitHub Pages is a suitable destination, but the current repository has deployment without a quality barrier. The release baseline is therefore **static and progressively enhanced; test-gated and protected; WCAG 2.2 AA; Chromium plus Firefox/WebKit smoke coverage; Lighthouse 90+ lab performance; identity-consistent SEO; and a post-deploy SHA/route smoke check**.
