# Parishkar Pruning Plan (73 Root HTML Pages → ~10 Core Views)

Inspired by NammaKasa's 30-second, single-purpose civic reporting flow. Nothing is deleted—retired pages move to `_archive/` via `tools/archive-pages.sh` so git history and code remain intact.

## 1. Keep as Core Views (Primary Product)

| File | Role in Slim App |
|---|---|
| `kasa.html` | Primary entry: live map + 30-second Report CTA |
| `case.html` | Report detail & contextual action drawer (`Verify Fix`, `Draft RTI`, `Escalate`, `9:16 Share Card`) |
| `ward.html` | Accountability Leaderboard hub (`Ward` / `Councillor` / `MLA` / `MP` / `Works` / `Promises`) |
| `analytics.html` | Unified Stats view (merges `data.html`, `godseye.html`, `compare.html`, `districts.html`, `record.html`) |
| `open-data.html` | Open JSON/CSV API download page for journalists & researchers |
| `communities.html` | Communities + Noticeboard + Weekly Digest hub |
| `add-town.html` | Expand Parishkar to a new town/district |
| `admin.html` | Unified Moderation + Partner Queue (`system-admin.html`, `partner.html` folded in as tabs) |
| `methodology.html` | Footer: How verification & SLA tracking work |
| `rules.html` | Footer: Community & reporting rules |
| `privacy.html` | Footer: Privacy Policy |
| `terms.html` | Footer: Terms of Use |

## 2. Move to `_archive/off-topic/` (Scope Creep — Cut from Nav)

- `snakes.html` — wildlife / snakebite guide
- `antivenom.html` — medical antivenom directory
- `dogs.html` — stray animal tracking
- `blood.html` — overlaps with standalone Raktokosh app (link out instead)
- `india-health-projects.html` — unrelated national dataset
- `internet-speed.html` — unrelated national speed atlas
- `tourism.html` — separate tourism guide
- `routes.html` — walking/running/cycling routes
- `pandals.html` — seasonal festival guide
- `ray.html` — essay / concept page
- `hostel.html` — convert into a report category tag inside `kasa.html`

## 3. Move to `_archive/redirects/` (Tiny 300–600 B Stub Files)

- `audience.html`
- `digest-subscribe.html`
- `evidence.html`
- `live-intelligence.html`
- `map.html`
- `suggestions.html`

## 4. Move to `_archive/merged/` (After Consolidating into Core Tabs)

| Group | Archive These | Merge Destination |
|---|---|---|
| Stats / Data | `data.html`, `godseye.html`, `compare.html`, `districts.html`, `record.html` | `analytics.html` |
| Accountability / Tenders | `cag.html`, `njdg.html`, `pmgsy.html`, `money.html`, `works.html`, `promises.html`, `mp.html`, `municipality.html`, `offices.html` | Tabs inside `ward.html` |
| Escalation / Legal | `escalate.html`, `grievance.html`, `rti.html`, `rti-letter.html`, `helplines.html` | Action drawer inside `case.html` |
| AI / Helper UI | `assistant.html`, `solutions.html`, `system.html`, `system-tools.html` | In-app Ask/Help sheet inside `kasa.html` |
| Admin / Partner | `system-admin.html`, `partner.html` | Tabs inside `admin.html` |
| Community / Digest | `noticeboard.html`, `digest.html`, `calendar.html`, `poster.html` | Tabs inside `communities.html` / `case.html` share modal |
| Map Layer Pages | `waste.html`, `toilets.html`, `schools.html`, `adopt.html` | Toggleable layer filters on `kasa.html` map |
| Meta / Planning | `blueprint.html`, `plan.html`, `circle.html`, `rejected.html`, `join.html`, `suggest-feature.html`, `changelog.html` (125 KB) | Link from footer / GitHub Releases / `_archive/` |
| Landing | `index.html` | Redirect to `kasa.html` or condense to an `/about` intro |
| OG Generator | `og-card.html` | Keep in `tools/` (already excluded from Pages deploy) |

## 5. Safe Execution Order

1. Preview moves with zero changes:
   ```zsh
   bash tools/archive-pages.sh
   ```
2. Apply Stage 1 only (off-topic pages + redirect stubs):
   ```zsh
   bash tools/archive-pages.sh --apply-safe
   ```
3. Wire `nav-minimal.html` into `kasa.html` and verify links with browser smoke tests.
4. Apply Stage 2 (`_archive/merged/`) only after each target tab is live.
5. Add `_archive` to `.github/workflows/github-pages.yml` and `.assetsignore` so archived pages are never published.
