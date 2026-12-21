# webtext

A web textbook plus club materials. Pages are plain text files; [Quarto](https://quarto.org) turns them into the
site and GitHub Pages hosts it. "webtext" is a working name: change it in `_quarto.yml` and `index.qmd`.

## Put it online (once)

1. Create a new **public** repository on GitHub and push this folder to its `main` branch.
2. In the repository: **Settings > Pages > Build and deployment > Source: GitHub Actions**.
3. Open the **Actions** tab and wait for "Publish site" to finish. The site is then at
   `https://<your-username>.github.io/<repository-name>/`.

After that, every change pushed to `main` rebuilds the site by itself. You never have to build it on your own
computer, and you can fix a typo straight from GitHub's web editor.

## Write

| To do this | Do this |
|---|---|
| Add a chapter | Copy `textbook/00-how-a-chapter-is-built.qmd`, rename it, and set `title`, `description` and `chapter` at the top. |
| Reorder chapters | Change the `chapter:` numbers. The list and the previous/next links follow them, not the file names or dates. |
| Add club material | Copy `materials/2026-12-07-example-handout.qmd` and set its `date`. Newest is listed first. |
| Share a PDF or slides | Put the file next to the page and link it: `[Slides](slides.pdf)`. |
| Remove the samples | Delete the two sample chapters and the example handout once you have real pages. |
| Hide the "Chapter N · Topic" line above a title | Add `hide-label: true` to the page's top block. The chapter keeps its number and its place in the list. |
| Add a collapser | Wrap the text in `::: {.callout-note collapse="true" icon=false}` ... `:::` and give it a `## Title` line inside. |
| Put a picture in the margin | Wrap the image in `::: {.column-margin}` ... `:::`. For two side by side, add `::: {.wt-boxes}` inside it. |
| Add an interactive figure | Put an empty `::: {#some-id}` ... `:::` where it goes. A script in a folder next to the chapter draws into it: see `textbook/02-bias-variance/figures.js`, which the chapter loads from its top block. |

The top block of a chapter:

```yaml
---
title: "Conditional expectation"
description: "One line shown under the title and in the chapter list."
chapter: 3                  # position in the textbook
topic: "Probability"        # optional label
prereqs: "Chapters 1 and 2" # optional, shown as "Builds on ..."
---
```

`textbook/00-how-a-chapter-is-built.qmd` shows the syntax for maths, definitions, theorems, proofs and figures.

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
- `assets/chapters.ejs`: one row of the chapter list.
- `tools/plates.py`: draws the header image for each page. It runs before every build and only draws the ones
  that are missing. Each page gets its own ranges, seeded from its path. To change the ink, edit `INK`, change
  `$wt-accent` in `assets/theme.scss` to match, and run `python3 tools/plates.py --force`.
- `tools/plate.lua`: points each page at its header image and adds the previous/next chapter links.
- `textbook/<chapter>/`: a chapter's own pictures and its figure script, when it has any. The figures' shared look
  (cards, buttons, sliders, legends) is in the last section of `assets/theme.scss`.
- `.github/workflows/publish.yml`: the automatic rebuild.

## Known limits

- Everything here is public, including the page sources. Keep members-only material somewhere else.
- Theorems are numbered within a chapter (Theorem 1, 2, ...), not as 3.1, 3.2.
- Chapters with Python code cells that run at build time need extra setup in the workflow.
