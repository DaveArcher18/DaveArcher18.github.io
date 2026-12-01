# David Bowman — personal website

A small static personal site: a vestibule with two wings.

- `/` — the vestibule. A guilloché plate, and two doors: Mathematics and AI Engineering.
- `/maths/` — the mathematical record: thesis, publication, seminars, workshops, notes, conferences.
- `/ai/` — the AI engineering record: what I do, work, timeline, contact.
- `/instruments/guilloche/` — the guilloché study behind the landing plate.

Plain static HTML and CSS, with a little JavaScript for the canvas. No build step and no framework.

## Running locally

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Serve from the repository root; the vestibule pages use root-absolute paths.
