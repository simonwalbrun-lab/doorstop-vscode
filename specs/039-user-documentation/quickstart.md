# Quickstart / Review: User Documentation (039)

Documentation-only spec: these checks replace automated tests (Constitution VIII exemption).

## Automatic checks (run from the repo root, Git Bash)

```bash
# SC-003 / FR-006: every image reference resolves and has alt text
# (the path must contain a "/", so the placeholder `![name](link)` in object-storage.md is skipped)
grep -ohE '!\[[^]]*\]\([^)]*/[^)]*\)' doc/user-guide.md doc/object-storage.md doc/filters.md doc/test-report-matrix.md | while read -r m; do
  alt=$(sed -E 's/!\[([^]]*)\].*/\1/' <<<"$m"); p=$(sed -E 's/.*\(([^)]+)\)/\1/' <<<"$m")
  [ -n "$alt" ] || echo "NO ALT: $m"; [ -f "doc/$p" ] || echo "MISSING: $p"
done

# SC-004 / FR-008: every contributed setting is named in the guide
node -e "const c=require('./package.json').contributes.configuration;const t=require('fs').readFileSync('doc/user-guide.md','utf8');[].concat(c).flatMap(x=>Object.keys(x.properties||{})).filter(k=>!t.includes(k)).forEach(k=>console.log('MISSING SETTING',k))"
```

Expected: no output from either.

## Review (manual)

| # | Check | FR / SC |
| --- | --- | --- |
| 1 | `README.md` links to `doc/user-guide.md` | FR-001 |
| 2 | Contents lists getting started, every README "Features" heading, settings; every link jumps to its section | FR-002, SC-001 |
| 3 | Each feature section has numbered steps naming the UI element/command/key | FR-003 |
| 4 | Each feature section says what it changes on disk (or that it changes nothing) and what runs automatically | FR-004 |
| 5 | Getting started and every feature section show at least one screenshot | FR-005, SC-001 |
| 6 | Getting started covers prerequisites and first start | FR-007 |
| 7 | Version line matches `package.json` version | FR-009 |
| 9 | The three detail pages are linked from their guide sections, have How it works / Examples / Reference, and every in-page and cross-page link resolves | FR-010 |
| 8 | `[manual]` A person new to the extension completes getting started + one feature section in < 15 min | SC-002 |
