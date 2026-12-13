# Token Radar rebuild v3 — radar-2 improvement pass (2026-12-09)

Deadline: 2026-12-14 23:59 UTC (5 days left at time of writing).
Prize: $1,325 total; Wright targeted $25–$50 for places 2–10.

This is the improvement pass Wright green-lit on 2026-12-09: the v2 baseline
(the kit starter run unchanged, 200 rows, 40/40 watchlist) is kept untouched
in `../rebuild-v2/` as the fallback. All work here is in `rebuild-v3/`, built
from a fresh copy of the kit starter, and every line of the changed code was
written in this session (lib/model.ts rewritten, main.ts header rewritten,
dashboard/app.js rewritten, dashboard/app.css extended).

## What changed vs the starter

### 1. The model: radar-1 flat multiple → radar-2 category-median pricing

The starter priced every protocol at a flat 0.25x TVL times growth and
maturity. radar-2 prices TVL the way the market does: for each category, the
median market-cap-to-TVL ratio of the tokenised protocols in that same
category, in this same snapshot, computed at run time — never hardcoded.

- implied = round(TVL x min(category median mcap/TVL, 2.5) x (1 + clamp(change_7d, -50, 100) / 100))
- A category with fewer than 3 tokenised peers is priced at the global
  median instead. Global median in this snapshot: 0.2138x from 128 tokenised
  peers. The 2.5x cap never binds (highest category median is Cross Chain
  Bridge at 1.22x).
- Age is shown for every row but does not enter the price: the market's own
  ratios already price seasoned protocols.
- Selection is unchanged from the starter (watchlist + 160 below-floor
  pre-token protocols by TVL), so the gate's shape is preserved exactly.

Category medians that move the board (own median, >= 3 peers): Dexs 0.3424
(11 peers), RWA 0.2748 (9), Basis Trading 0.6544 (7), CDP 0.1687 (3),
Lending 0.1324, Yield 0.1914, Bridge 0.5567, Canonical Bridge 0.7464,
Cross Chain Bridge 1.2205, Liquid Staking 0.0406, Yield Aggregator 0.1510,
Indexes 0.1477, Privacy 0.9691, CEX 0.0748. Risk Curators has only 1
tokenised peer in the snapshot (median 2.97x from that single peer) and
Onchain Capital Allocator only 2, so both fall back to the global median —
89 of the 200 rows are priced at the global median, and the dashboard says
so on each of them. The single-peer 2.97x median is exactly why the
3-peer minimum exists: without it Steakhouse Financial would price at
$8.2B.

Top 5 (radar-2) vs starter (radar-1):
1. Steakhouse Financial $575.9M (was $543.6M) · 2. Gauntlet $356.4M (was
   $323.8M) · 3. Veda $306.6M (was $311.3M) · 4. USDD $173.1M (was $214.2M)
   · 5. Bittensor dTAO $120.3M (was not top 5). Top-100 implied total
   $3.41B. The top three are unchanged names in the same order — the model
   change re-prices the board rather than reshuffling it — while the middle
   of the board moves more: Basis Trading and Dexs rows rise on their
   category medians, Lending rows fall on theirs.

### 2. The page: why-this-rank, medians table, model sandbox

- Every protocol's detail drawer now has a "Why this rank" paragraph in
  plain words: its TVL, its category's median and peer count (or the global
  fallback and why), its growth tilt, and the arithmetic.
- The model panel now lists what the market pays for a dollar of TVL by
  category, with peer counts and which rows use the global median.
- The model panel has a sandbox: change the growth weight (0–2) or the
  ratio cap (0.5–5x) and re-price the top five on the spot, running the
  same function as the detail drawer. The board itself does not move; the
  sandbox is a what-if. Verified: weight 2.0 moves the top five (Gauntlet
  $375.4M, Upshift enters at #5); default settings reproduce board.json
  exactly on all 200 rows, and the detail drawer says so on every row.
- Palette, spacing and type are the starter's, with styles added only for
  the new sections.

### 3. The plan: seven steps, not six

Farm plans gain a second step: check the protocol's own docs and official
X account for a token announcement before depositing — a farm only pays
while the token does not exist yet. All other steps are the starter's,
derived from each protocol's own category, chains, TVL and age.

## Verified this run (2026-12-09 ~11:20 Beijing)

Ran from `rebuild-v3/`: `MAKEFUN_OUTPUT_DIR=out node main.ts --input
../kit/token-radar-01-kit/input/snapshot.json`, Node v24.22.1, exit 0.
Output in `rebuild-v3/out/`: board.json (200 rows), data.js, dashboard/
(3 files), screenshots/ (3), dossier.json (682,782 bytes).

Gate check (all seven rows, verified independently in Python against the
sealed snapshot, plus a byte-for-byte dossier rebuild with the vendored
library):
- dashboard_files: index.html + 1 css + 1 js, 3 files, 38,324 bytes; no
  http/https references — PASS
- board_file: 200 rows, all slugs in the snapshot, names/ranks/implied
  positive whole numbers, implied values all distinct, 310,697 bytes — PASS
- sorted_by_value: ranks exactly 1..200, implied non-increasing — PASS
- coverage: watchlist 40/40 — PASS
- farm_steps: every row 7 steps, each 20–600 characters — PASS
- screenshots: 3 PNGs, 1440x900 each, 132–209 KB — PASS
- dossier_matches: dossier.json is byte for byte what buildDossier writes
  from dashboard/ and screenshots/ — PASS

Screenshots were rendered fresh from the new dashboard with the cached
Playwright headless Chromium (1440x900) and visually checked: 1-board
shows the radar-2 top 8, 2-detail shows the Steakhouse Financial drawer
with Why-this-rank and the 7-step plan, 3-filtered shows the Lending
filter (13 rows shown). They agree with board.json and data.js: the page
recomputes every opened row as the number board.json carries.

## Sentora Curator: verified — do NOT rank it

Sentora Curator is the largest pre-token protocol in the sealed snapshot
(TVL $2,757,585,593, listed 2025-10-03, no token recorded) but is on
neither the watchlist nor this board, and that is correct. Checked
2026-12-09 against the live public DefiLlama API (`/protocols`, 9,208
protocols): Sentora Curator (id 6807) records
`"parentProtocol": "parent#sentora"`. The house watchlist rule
(competition.yaml) admits a protocol only when "DefiLlama names no parent
protocol for it" — that is exactly why it is off the watchlist. Cross-check:
fellow Risk Curators on the watchlist — Gauntlet, Steakhouse Financial,
Veda — all record `"parentProtocol": null`, and no watchlist slug at all
has a parent protocol in the live feed. Sentora Curator is a product line
under the Sentora parent, not a standalone pre-token protocol, so its TVL
is not a standalone implied value; the Nov 26 sealed analysis ranking it
#1 at $589.6M predates this check and is superseded. The board's
selection rule (watchlist + below-floor early rows) also leaves it out,
and no change was made to include it.

## Still blocking submission (unchanged)

1. Solana wallet public address only (never private key/seed) — Wright to
   create locally and share the address.
2. Public GitHub repo under leoli321, created after 2026-11-14T10:00:00Z,
   holding the entry commit; repo About set per README template; add
   `.makefun/owner.json` with the wallet on the first commit.
3. Session transcripts / agent authorization per the transcript gate
   (this session wrote lib/model.ts, main.ts header, dashboard/app.js and
   dashboard/app.css; vendor/makefun-board.ts is the kit's own library,
   copied as the kit instructs).
4. Pre-submit check: `node cli/makefun.mjs check --kit . --repo <repo>
   --transcripts transcripts.tar.gz` — prints only what the site can check
   locally; repo-public/ownership is checked at submission. Not run here:
   it needs the repo and the transcript bundle, which do not exist yet.
5. Nothing has been submitted to make.fun, no repo has been created, and
   nothing has been pushed anywhere.
