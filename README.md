# David Bowman - Personal Website

A lightweight static personal website for David Bowman, AI Engineer at Elixirr Digital.

The site is designed as a client-facing personal profile: it introduces David's current AI engineering work and interests, while preserving an archive of his previous mathematical writing, seminars, and workshops.

## Purpose

- Present current, controlled information about David Bowman for search engines and AI summaries.
- Give clients and potential clients a friendly, professional picture of David's work style and capabilities.
- Describe AI engineering interests in general terms without disclosing protected client or Elixirr Digital IP.
- Keep mathematical background visible under a clear "Past Life As A Mathematician" heading.

## Site Structure (2026 Overhaul)

The site is split into three lanes behind a shared top navigation (implemented from the planned "Work | Thoughts | Past" overhaul):

- **Work** (`index.html`) — current professional work: hero, AI Engineering, How I Work, and Contact.
- **Thoughts** (`thoughts.html`) — blog posts and essays; individual posts live under `thoughts/`. First post: "Talent Arbitrage in the Agentic Age".
- **Past** (`past.html`) — the mathematical career: publications, seminars, workshops, writing and notes, and conferences (the former "Past Life As A Mathematician" archive, moved wholesale).

## Project Structure

```text
.
|-- index.html          # Work: hero, AI engineering, how I work, contact
|-- thoughts.html       # Thoughts: essay index
|-- thoughts/           # Individual essay pages
|   `-- talent-arbitrage.html
|-- past.html           # Past: mathematical archive
|-- styles.css          # Responsive styling and visual system (shared)
|-- script.js           # Minimal progressive enhancement (shared)
|-- favicon.ico         # Site icon
|-- assets/
|   |-- corporate_me.png
|   |-- maths_me.png
|   `-- pdfs/           # Mathematical notes, syllabi, and reports
`-- branding/           # Reference branding material, not required at runtime
```

## Main Sections

- **Work / Hero**: current role and professional introduction.
- **Work / AI Engineering**: general areas of current work and interest.
- **Work / How I Work**: communication, ownership, collaboration, and adaptability.
- **Work / Contact**: email and public profile links.
- **Thoughts**: essays on AI engineering and the tech industry, with cited sources.
- **Past / Publications And Seminars**: publications, seminars, and workshop organisation.
- **Past / Writing And Notes**: public PDFs, thesis work, and informal mathematical writing.
- **Past / Conferences And Workshops**: selected mathematical events attended.

## Running Locally

Open `index.html` directly in a browser, or serve the folder locally for the most realistic behaviour.

### Python 3

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

### Other Local Server Options

```bash
# Node.js, if npx is available
npx serve .

# PHP
php -S localhost:8000
```

## Editing Guidance

- Update visible content in the relevant HTML page (`index.html`, `thoughts.html`, `past.html`, or a post under `thoughts/`).
- New essays: copy the structure of `thoughts/talent-arbitrage.html` and add the post to the list in `thoughts.html`.
- Update styling in `styles.css`.
- Keep `script.js` minimal; the site should remain usable without JavaScript.
- Keep client and employer work general and non-confidential.
- Add new mathematical PDFs under `assets/pdfs/` and link them from the relevant section.

## SEO Notes

The homepage includes:

- A descriptive page title: `David Bowman | AI Engineer at Elixirr Digital`.
- A meta description with current role, AI engineering focus, and mathematical background.
- Open Graph metadata for link previews.
- JSON-LD `Person` schema for machine-readable profile information.

## Deployment

This repository is intended to remain a simple static site suitable for GitHub Pages. There is no build step, package manager, or framework dependency.
