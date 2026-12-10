# AGENTS.md — CityLocs theme working agreement

Instructions for AI coding agents (Codex, Claude Code, and any others) working in this
repo. **Read this before editing anything.** These rules exist because we have already
been burned by ignoring them (see "Incidents" below).

---

## 1. Golden rule: the LIVE theme is the source of truth — NOT git

The deployed **live Empire 13 Migration Clean theme (`#153643909208`, store `citylocs` / `5196401`)** is
the real state of the world. GemPages, the Shopify theme editor, installed apps, and other
agent sessions all edit it **out-of-band**. Git only mirrors + pushes our custom files; it
cannot "drive" the store. The local repo drifts from live constantly.

**Consequence:** the local copy of a theme file may be stale. Live files often carry
hand-written CSS/JS that exists **nowhere** in this repo, git history, or GemPages' inline
config. Pushing a stale local file to live **erases** that live-only work.

### Before editing ANY theme file
```bash
shopify theme pull --store citylocs --theme 153643909208 --only <path> --path <tmp>
```
Compare against the local copy. Do not trust that the local file is current.

### After editing
```bash
shopify theme push --store citylocs --theme 153643909208 --allow-live --only <path> --nodelete
```
Then **re-pull to verify** — the CDN serves stale asset bytes for minutes, so a re-pull is
the only remote truth. Push only the file(s) you touched. Never a bulk push.

### After any theme rollback / republish
They republish the theme after security incidents. Only files pushed **after** the
rollback survive, so re-push our whole custom file set when this happens.

---

## 2. Multi-agent coordination (Codex + Claude at the same time)

Both agents operate on this same repo and machine. To avoid clobbering each other:

- **Divide by area/file, not just "both on the branch."** Agree who owns what before
  starting. Suggested split lives in section 5.
- **`shopify theme pull --only <path>` before editing** protects you from BOTH the other
  agent's edits and live out-of-band edits. This is the single most important habit.
- **Do not edit the same file simultaneously.** If you must touch a shared file, say so.
- **One logical change per commit**, with a clear message, so the other agent can follow.

### Stale git lock gotcha
Crashed Codex/git processes leave `*.lock` files (e.g.
`.git/packed-refs.lock`, `.git/refs/codex/turn-diffs/captures/**/base.lock`) that block
commits and cause `git fsck` badRefContent errors. Fix:
```bash
find .git -name "*.lock" -type f -delete
```

---

## 3. Git & deploy constraints

- **This shell CANNOT push to GitHub** (`could not read Username for https://github.com`
  — no creds/TTY, https remote). **Diane pushes via GitHub Desktop.** Stage and commit
  locally; do not attempt `git push`.
- **Branches:** `pack-builder-cart-fixes` is the de-facto trunk (~121+ commits ahead of
  `main`). Confirm the target branch before committing; do not merge to `main` without
  asking.
- Deploys to the store go through the **Shopify CLI** (`shopify theme pull/push`), never
  through git.

---

## 4. GemPages files — extra caution

For any `sections/gp-section-*.liquid` or `templates/product.gem-*.json`:

- **Always `shopify theme pull --only <path>` first** — live carries hand-CSS the repo
  never sees (e.g. golf grass footer, golf-ball background).
- **Do NOT "Publish" from the GemPages editor to recover visuals.** GemPages sections
  often also hold custom JS/CSS for our builders (pack-builder cart fixes:
  `.cl-add-to-bundle`, `.cl-golf-checkout`, `.cl-golf-summary`). Publishing can revert
  that work. Restore surgically in the theme file instead.

---

## 5. Project map (areas of ownership)

Ownership is split **by area/feature** to avoid file conflicts. The owner leads changes in
their area; the other agent asks before editing there. Shared/handoff work is called out
explicitly. Adjust this table as priorities shift.

| Area | Owner | Where it lives |
|------|-------|----------------|
| Empire 13 migration | Codex | flex-PDP variant picker, gallery, product-form; `Empire 13 Migration Clean/` |
| Pack-builder ("Buy More Save More") | Claude | `snippets/cl-pack-grid*`, GemPages golf/pins sections |
| AI-hat / image-hat customizers | Claude | Cloudinary-backed; `templates/product.image-hat-upload.json`, related assets |
| Plate preview | Claude | `CL_PLATE_CFG` / `window.CLPlatePreview` |
| Fixed 3-hat bundle | Codex | cart-transform Shopify Function (`citylocs-functions` app) |
| Tiered discounts | Codex | tag-based CityLocs custom app |
| Crawler / bot mitigation | Codex | `templates/robots.txt.liquid` |

Detailed context for each lives in Claude's memory index; ask before deep work in an
unfamiliar area.

### Handoff → Codex: Empire 13 migration (start here)

Codex owns the Empire 13 migration. Starting state:

- **Latest work:** commit `a94e606` — "Empire 13 migration: flex-PDP variant picker,
  gallery, product-form updates". This is mid-flight, not finished.
- **Working folder:** `Empire 13 Migration Clean/` — the Empire 13 theme copy being
  migrated into. Read `Empire 13 Migration Clean/MIGRATION_AUDIT.md` first for scope and
  status; `.migration-tools/` holds the helper scripts.
- **Files touched in `a94e606`** (the live edge of the migration):
  - `Empire 13 Migration Clean/snippets/section.flex-pdp.variant-picker.liquid` (bulk of it)
  - `Empire 13 Migration Clean/snippets/section.flex-pdp.liquid`
  - `Empire 13 Migration Clean/snippets/section.flex-pdp.media-gallery.liquid`
  - `Empire 13 Migration Clean/snippets/product-form.liquid`
  - `Empire 13 Migration Clean/snippets/product.hot-reload.liquid`
  - `Empire 13 Migration Clean/assets/cl-pack-grid.js`
- **Reminders:** honor §1 (pull-before-edit / push-only-your-file) and §4 (GemPages
  caution) even inside this folder. Coordinate before touching pack-builder files
  (`cl-pack-grid*`) — those overlap with Claude's area.

### RESOLVED: golf builder is now theme-owned (2026-12-02)

The old 3-way merge task is obsolete. The golf-hats pack-builder code no longer lives
in `sections/gp-section-623576563790643742.liquid`. It now lives in theme files that a
GemPages republish never touches:

- `snippets/cl-golf-builder.liquid` (metafield config + `cl-free-gift-buy2-init` render + CSS/JS tags)
- `assets/cl-golf-builder.css`
- `assets/cl-golf-builder.js` (has a load guard, `window.__clGolfBuilderInit`)

In the GemPages editor (page `623565268597080822`) the Custom Code element (`gsftd6nWbr`)
contains ONLY `{% render 'cl-golf-builder' %}`. The section itself is now GemPages markup
plus the grass-footer / golf-ball CSS, so republishing loses nothing of ours.

**Rules going forward**
- Edit the builder in the snippet/assets (pull-before-edit and push-only-that-file still
  apply), never by pasting code back into the GemPages Custom Code element.
- Do NOT restore an older version from GemPages history; it may bring back the old inline code.
- If the builder ever vanishes after a GemPages publish, check that the Custom Code element
  still holds the render line.
- The builder must not depend on GemPages' card markup staying fixed. GemPages moved the
  product handle from the card's `gp-data`/`gp-context` attribute into
  `<script type="application/json">` blocks, which silently broke discounts and the
  sold-out check. Always get the handle via `getProductHandleFromCard()` (checks both).
- Sold-out is decided by the SELECTED variant's `available` flag from `/products/<handle>.js`,
  not by the card's default-variant `gp-data` stock (it does not follow the swatch).
- Test sold-out variants in both the card button and the quick-view modal.
- Tip: when checking live in the in-app browser, make sure it is not stuck in a theme
  preview (the "Draft" bar), or you will be testing the wrong theme.

---

## Rollbacks (shared by Codex and Claude)

The shared rollback index is `../Dev Site/rollbacks/README.md` (full path
`/Volumes/CL Media Server/WEB/Shopify/Dev Site/rollbacks/README.md`). It covers live theme
changes too. It is not in git.

- **Before deploying** a change someone may want to reverse: pull the current file (or copy the
  GemPages Custom Code block), save the originals under `rollbacks/<short-change-name>/` with
  their Shopify paths, verify the copies match, and add an index entry (date, store, theme ID,
  pages, files or blocks, smallest way back). Do not keep the only copy in a temp folder.
- **Verify** the affected customer flow at phone width first, then tablet and desktop.
- **After any GemPages publish** of a page with our custom code: compare its
  `sections/gp-section-*.liquid` with the latest baseline in that index.
- **Rolling back:** pull fresh, compare with the saved original, keep later edits, and apply the
  smallest reversal. Restore GemPages blocks in the editor so a publish keeps them.

---

## 6. Guardrails

- Match surrounding code style; don't reformat files you're not changing.
- Test/verify changes against the live preview before declaring done.
- Don't add dependencies, tracking, or third-party scripts without asking.
- Surface anything that looks like out-of-band tampering rather than "fixing" it silently
  (we've had a checkout-hijack injection incident via app data).

---

## Incidents that shaped these rules

- **2026-08-12** — Pushed a stale local `gp-section-623576563790643742.liquid`, erasing
  live-only grass-footer + golf-ball CSS on desktop and mobile. Recovered by hand.
  Lesson: pull-before-edit on every GemPages file.
- **2026-08-10** — A theme republish wiped a `theme.liquid` include and a local working
  file mid-session. Lesson: re-push the custom file set after any rollback.
- **2026-07-22** — Checkout-hijack injection via Qikify app data. Lesson: treat unexpected
  injected content as hostile; report, don't absorb.
