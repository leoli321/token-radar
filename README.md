# Token Radar — radar-2

Pre-token protocols ranked by implied value, priced the way the market
prices TVL: for each category, the median market-cap-to-TVL ratio of the
tokenised protocols in that same category, computed at run time from the
snapshot itself — never hardcoded.

```
implied = round(TVL x min(category median mcap/TVL, 2.5)
                x (1 + clamp(change_7d, -50, 100) / 100))
```

A category with fewer than 3 tokenised peers falls back to the global
median (0.2138x from 128 tokenised peers in this snapshot), so a single
outlier peer cannot price a whole category. Age is shown for every row
but does not enter the price: the market's own ratios already price
seasoned protocols.

## What's here

- `main.ts` — entrypoint (Node 22+, standard library only). Reads the
  sealed snapshot, scores every pre-token protocol, writes the ranked
  board and the dossier.
- `lib/model.ts` — the radar-2 model: category medians, implied values,
  farm plans.
- `dashboard/` — static page (no framework, no network): the board,
  a "Why this rank" paragraph per protocol, the category-medians table,
  and a model sandbox that re-prices the top five live.
- `out/` — output from the sealed snapshot: `board.json` (200 rows,
  watchlist coverage 40/40), `data.js`, `dossier.json`, dashboard copy.
- `screenshots/` — board, detail drawer, and filtered view.
- `REBUILD_NOTE.md` — what changed vs the kit starter and how it was
  verified.

Top of the board: Steakhouse Financial ($575.9M), Gauntlet ($356.4M),
Veda ($306.6M), USDD ($173.1M), Bittensor dTAO ($120.3M).

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

## License

See `LICENSE`.
