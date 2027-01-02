# Random Walks

A web textbook and essays. Pages are plain text files; [Quarto](https://quarto.org) turns them into the
site and GitHub Pages hosts it. The site name is set in `_quarto.yml` and `index.qmd`.

## Put it online (once)

1. Create a new **public** repository on GitHub and push this folder to its `main` branch.
2. In the repository: **Settings > Pages > Build and deployment > Source: GitHub Actions**.
3. Open the **Actions** tab and wait for "Publish site" to finish. The site is then at
   `https://<your-username>.github.io/<repository-name>/`.

After that, every change pushed to `main` rebuilds the site by itself. You never have to build it on your own
computer, and you can fix a typo straight from GitHub's web editor.

## Write

The site has two kinds of page:

- **Chapters** live in `textbook/`, in one folder per sequence: `stochastic`, `learning`, `inference`, `time-series`.
  Within a sequence they are read in order.
- **Essays** live in `essays/`. They stand alone and are listed newest first.

A third kind, club materials (`materials/`, listed newest first), was taken out for now. To bring it back, restore
the `materials/` folder from the git history and add it to the nav bar in `_quarto.yml`.

| To do this | Do this |
|---|---|
| Add a chapter | Copy `textbook/_template.qmd` into a sequence folder, rename it, and set `title`, `description`, `chapter` and `date` at the top. |
| Reorder chapters | Change the `chapter:` numbers. The list and the previous/next links follow them within each sequence, not the file names or dates. |
| Add an essay | Copy `essays/_template.qmd`, rename it, and set `title`, `description` and `date`. |
| Add a sequence | Make a folder in `textbook/` with a `_metadata.yml` that names it (copy one from another sequence), then add a listing entry and a block for it in `textbook/index.qmd`. |
| Share a PDF or slides | Put the file next to the page and link it: `[Slides](slides.pdf)`. |
| Recommend something to read | Copy an entry in the list at the top of `reading.qmd` and change its `title`, `url`, `tag`, `source`, `by` and `description`. |
| Keep a draft unpublished | Start its file name with an underscore. |
| Lock a page behind a password | Add `protected: true` to its top block and move everything under the top block into `_private/<same folder>/<same name>.md` (a folder git never sees). Build the site, then commit the encrypted copy it writes to `locked/`. The password is read from a one-line file called `.page-password` (never committed). While writing, run `python3 tools/watch-private.py` next to the preview so it notices your edits. How it works, and what it does not hide: the top of `tools/lock.ts`. |
| Hide the "Sequence · Chapter N" line above a title | Add `hide-label: true` to the page's top block. The chapter keeps its number and its place in the list. |
| Add a collapser | Wrap the text in `::: {.callout-note collapse="true" icon=false}` ... `:::` and give it a `## Title` line inside. |
| Put a picture in the margin | Wrap the image in `::: {.column-margin}` ... `:::`. For two side by side, add `::: {.wt-boxes}` inside it. |
| Add an interactive figure | Put an empty `::: {#some-id}` ... `:::` where it goes. A script in a folder next to the chapter draws into it: see `textbook/learning/01-bias-variance/figures.js`, which the chapter loads from its top block. |
| List what an essay takes on faith | Wrap a bullet list in `::: {.taken-on-faith}` ... `:::`. |

The top block of a chapter:

```yaml
---
title: "Conditional expectation"
description: "One line shown under the title and in the lists."
chapter: 3                  # position within its sequence
date: 2026-12-27            # the day it was posted: orders the Latest list on the home page
prereqs: "Chapters 1 and 2" # optional, shown as "Builds on ..."
---
```

The folder a chapter sits in decides its sequence. A sequence with no chapters yet stays hidden on the Textbook page
(the build prints a harmless "doesn't match any files" warning for it). A chapter's date orders the Latest list but
is not printed on the chapter itself; essays print theirs.

`textbook/_template.qmd` shows the syntax for maths, definitions, theorems, proofs and figures.

## Preview on your own computer (optional)

Install [Quarto](https://quarto.org/docs/get-started/), then:

```
pip install numpy pillow
quarto preview
```

## Where things live

- `_quarto.yml`: site name, nav bar, site-wide settings.
- `assets/theme.scss`: all colours, fonts and layout. The colours are named at the top.
- `assets/title-block.html`: the top of every page (header image, label, title, description).
- `assets/chapters.ejs`: one row of a sequence's chapter list. `assets/posts.ejs`: one row of the Latest and Essays lists.
- `tools/plates.py`: draws the header image for each page. It runs before every build and only draws the ones
  that are missing. Each page gets its own ranges, seeded from its path. To change the ink, edit `INK`, change
  `$wt-accent` in `assets/theme.scss` to match, and run `python3 tools/plates.py --force`.
- `tools/plate.lua`: points each page at its header image and adds the previous/next chapter links within a sequence.
- `textbook/<sequence>/<chapter>/`: a chapter's own pictures and its figure script, when it has any. The figures' shared look
  (cards, buttons, sliders, legends) is in the last section of `assets/theme.scss`.
- `.github/workflows/publish.yml`: the automatic rebuild.

## Known limits

- Everything here is public, including the page sources. Keep members-only material somewhere else.
- Theorems are numbered within a chapter (Theorem 1, 2, ...), not as 3.1, 3.2.
- Chapters with Python code cells that run at build time need extra setup in the workflow.
