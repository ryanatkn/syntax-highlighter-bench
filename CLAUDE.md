# syntax-highlighter-bench

> benchmark suite and results site for JS syntax highlighters

syntax-highlighter-bench (`@ryanatkn/syntax-highlighter-bench`) compares
Twinkleplop, Prism, Shiki, and fuz_code on the same inputs. Shiki's JS engine
and its Oniguruma wasm engine count as two libraries. A run produces one results
file holding many metrics; the site is a view over that file where a reader
picks the subset to compare.

Full runs from laptop1 are committed with the calibration, and the latest is
published as `results/latest.json`, so the site renders it. The committed
results files are data: never write a measured number in the docs. A table that
renders the file may show one, and prose may not.

Conventions and standing rules: the [fuz-stack skill](https://docs.fuz.dev/skills/fuz-stack).

## Checks

```bash
gro check     # typecheck, test, format check (run before committing)
npm run bench:deterministic -- --check  # fail if the committed file differs from what regenerates
npm run bench:smoke     # every library on every cell and cold-start scenario once, in parallel
gro format 'bench/**/*' # format the harness (plain `gro format` covers `src/`)
```

`gro check` lints only with `--lint`, and runs neither `npm` command. CI
(`.github/workflows/check.yml`) runs all three on its pinned Node version,
`gro check` with `--build --lint`. The deterministic check comes before the
smoke run because it builds the bundles that cold start imports.

Install with `npm ci`, never a bare `npm i`: it can rewrite the lockfile, which
moves the install closures the deterministic file records.

## Where to read

- **Adding or changing a library**: `README.md` § Adding a library for the
  steps, `bench/adapter.ts` for the contract, and the library's `notes.md`
- **The corpus**: `bench/corpus/README.md`
- **How a time is measured, and why**: `src/routes/docs/method/+page.svelte`,
  then `bench/run.ts` (a run), `bench/cell.ts` and `bench/measure.ts` (one
  process and its timing engine), `bench/coldstart.ts`, or `bench/journal.ts`
- **A parameter or a flag of a run**: `bench/run_options.ts`. A threshold the
  harness and the site share is in `src/lib/bench_constants.ts`, and the
  anchor's in `src/lib/results_schema.ts`
- **Bundle sizes, install footprints, retained heaps, token counts, output
  sizes**: `src/routes/docs/deterministic/+page.svelte`, then
  `bench/deterministic.ts` and the module of the number: `bench/sizes.ts`,
  `bench/install.ts`, `bench/heap.ts`, or `bench/outputs.ts`
- **Running the bench**: `README.md` § Running on your machine. Never start a
  full run, a calibration, or an A/A timing comparison without asking: a full
  run takes hours, and each needs a quiet machine. `--plan`, which measures
  nothing, the smoke run, and a tiny filtered run are fine
- **Publishing a run, or what a file in `results/` is**: `results/README.md`
- **What a results file holds**: `src/lib/results_schema.ts`
- **Which results file the site renders, and what fails its build**:
  `src/lib/site_results.ts`
- **A table of the site**: `src/lib/matrix.ts` for the model they share, then
  the `src/lib/*_matrix.ts` module that builds it; `src/lib/headline.ts` for the
  landing page
- **Editing a README or a docs page**: `src/test/docs_*.test.ts` hold some of
  them to the flags, parameters, and thresholds of the harness

## The harness runs on Node directly

`bench/*.ts` is executed by Node through type stripping, which needs no build
step and no flag. Every module there must hold to:

- erasable syntax only — no enums, parameter properties, or namespaces
  (`erasableSyntaxOnly` in `tsconfig.json` enforces it)
- imports with explicit `.ts` extensions that Node resolves on its own: relative
  paths, packages, and the `#lib/*` subpath imports in `package.json`, never
  SvelteKit's `$app/*` or a Vite alias
- `import type` (or inline `type`) for types

The site never imports from `bench/`. The harness may import the `src/lib/`
modules that import nothing (`bench_constants.ts`, `bench_format.ts`,
`ratio.ts`) and `src/lib/results_schema.ts`, which depends only on
`@fuzdev/fuz_schema` and `bench_constants.ts`.

`gro check` typechecks `bench/` (and `--lint` lints it), but `gro format` sweeps
only `src/` and the root config files. `src/test/bench/format.test.ts` fails
when a harness file is unformatted; fix it with the command above.

**Keep the spawning tests few.** `src/test/bench/run.spawn.test.ts` is the only
file that starts harness processes, and each costs a Node start. How a process's
ending is read is tested without one, through `read_cell_result`, and a whole
timed run through the `spawn_cell` seam. Tests use a results directory of their
own (`results_dir`). Only `run.spawn.test.ts`, `sizes.test.ts`, and the
`prepare_startup` tests in `coldstart.test.ts` run a real build.

## Corpus

**`bench/corpus/` is data, not code.** It holds `.ts`, `.svelte`, `.css`, and
other source files that are measured byte for byte, so every tool is kept off
it: `.formatignore`, the `exclude` in `tsconfig.json`, the `ignores` in
`eslint.config.js`, the format test's glob, and `-text` in `.gitattributes`. A
formatter run over a corpus file changes its hash, which `corpus:check` and the
tests report as a copy that no longer matches its pin. Never edit a file there;
replace it and update its pin. `corpus:check` alone can't verify a derived
stress input, whose hash isn't its pin's: `npm run corpus:stress -- --check` and
the tests regenerate it.

**Stress** (`stress/<lang>/`, `bench/corpus_stress.ts`): inputs that find each
library's worst cases, never pooled with another source and kept out of the
headline (which reads `neutral` only). The generator owns the directory: it
writes every file, removes any other, and writes the manifest entries of its
inputs. Never edit a file there: change the generator and run
`npm run corpus:stress`. Nothing is tuned to a library: a failure or a
crawl on one is a finding, reported, never smoothed by changing the input.
Shiki's wasm engine is far slower on the long-line inputs than anywhere else,
which lengthens a full run and that engine's corpus tests.

A new harness snippet (`harness/<lang>/`) must stay syntax-dense: every adapter
has to clear the snippet gate of `bench/check_output.ts` on it.

## Languages, libraries, and sets

The harness owns the language ids, in `bench/langs.ts`. Adding a language is one
line there. The tests then ask for a harness snippet in it, and for a timed one
also a neutral input at each of `small`, `medium`, and `large`, a Shiki sample,
a stress input, and every adapter's claim.

- **Timed** ids are the ones every library in the roster supports (a test fails
  when an adapter lacks one), so a timed cell is never missing a library by
  design.
- **Untimed** ids (`xml`) are named by the coverage matrix and feature sets
  only.

**One source of truth.** The results schema does not enumerate language ids. A
results file carries its own `langs` roster, the schema checks every language
reference against that roster, and the site reads the roster from the file. So
the ids live only in `bench/langs.ts`, the site imports nothing from the
harness, and adding an id needs no schema change. The same holds for libraries
(`meta.libraries`), feature sets (`sets`), and corpus inputs (`inputs`).

A library missing from a comparison is in one of two states, distinct end to
end:

- **unsupported** — the adapter doesn't claim the language: no entry in
  `coverage`, and a bundle entry of `{unsupported: [lang]}` for sets that need
  it
- **excluded** — the adapter claims the language but failed the pre-measurement
  output check: an entry in `meta.excluded`, or in `meta.startup_excluded` for a
  cold-start scenario

Neither is ever a zero or a geomean input.

`bench/sets.ts` declares `FEATURE_SETS`: named lists of language ids that bundle
size is measured over, fixed before any numbers exist so a set can't be tuned to
flatter a result. A set is named by content because the site is neutral:
fuz_code's full set is `web_rust`, footnoted as home turf.

## Results schema

Every number the site shows must come through `src/lib/results_schema.ts`.

- A parse returns its input, not a copy in the schema's key order, so
  `serialize_results` orders the keys itself (`order_keys_by_schema`): a results
  file is the same bytes however the harness built its objects.
- The harness's own schemas (`bench/`) use the same library and the shared
  pieces the module exports (`NonEmptyString`, `PositiveInt`, `BenchDatetime`,
  `keyed_record`, `refined`).
- `bench_results_is_publishable` alone decides whether a run can be published.
  The site and `bench/publish.ts` call it: never restate it. It deliberately
  doesn't look at `meta.process_noise`, an in-run A/A figure for the reader.
  Compare that with the calibration's `per_process`, never with `per_cell`,
  which pools several processes and would flag ordinary runs.
- The gap checks read the file alone, so they can't tell that an input, a whole
  mode, or every feature-set cold start is missing. That is deliberate: the
  modes come from the cells, so adding one doesn't make earlier files
  unparseable (`bench_results_find_gaps`, `bench_results_find_startup_gaps`).
- The committed runs and the calibration are parsed by it too, and only a new
  run can rewrite them: make a new field optional, as `heap_node` is, or
  `results/latest.json` stops parsing and the site's build fails.

## Adapters

`bench/adapter.ts` states the rules every adapter holds to.
`src/test/bench/adapters.test.ts` checks what a test can; whether a call is the
same stage is a judgment, made in `notes.md` and reviewed. The ones to know
before opening it:

- **Same stage** — the narrowest public entry doing the same work as the others.
  `notes.md` says which call and why it is comparable.
- **Explicit languages, no plain-text fallback** — a call for a language outside
  `langs`, or one `setup` wasn't given, throws `LangNotSetUpError`. That is the
  caller's mistake, and must not become a quiet exclusion: `check_output`
  rethrows it, and a cell process crashes on it.
- **Browser-safe** — no `node:` import, no Node global, no file access in
  anything under `bench/libraries/`, `bench/adapter.ts`,
  `bench/check_output.ts`, or `bench/langs.ts`. Disk access on a library's
  behalf goes in `bench/library_info.ts` and `bench/sizes.ts`.

**The loaded-language rule: a timed cell's process calls
`adapter.setup([cell.lang])` exactly once, for every library.** `setup` decides
more than what is callable: a language that embeds others by name highlights
them only when they are loaded (Markdown fenced blocks in Prism, Shiki, and
fuz_code; in Twinkleplop only for the languages passed to its Markdown
factories, and the adapter passes none). Under the rule no library loads another
language for Markdown fences, which matches the `single:<lang>` sets. Structural
embeds (`<script>` and `<style>` in HTML and Svelte) are always loaded with
their language. The exceptions come from what loads with Markdown itself:
Prism's Markdown depends on its markup grammar, so Prism still highlights a
fence tagged `html`, `xml`, `svg`, or `markup`, and fuz_code and Prism highlight
a fence tagged as Markdown. The output pass (`bench/outputs.ts`) also sets up
one language per process, always: Prism's registry is global and only grows.

**Shiki's per-line time limit is out of reach, not off.** Shiki stops tokenizing
a line after `tokenizeTimeLimit` (500ms by default) and returns the rest as one
token, so a cold first call on a busy machine returned fewer tokens than the
next call. A token count has to be the same anywhere, so
`bench/libraries/shiki.ts` passes a `tokenizeTimeLimit` no line can reach to
every call (not 0, which would also skip the clock read Shiki's default does
before every match, and read faster). Don't remove it: the deterministic file
and the count check after each timed batch both depend on it.

## Deterministic metrics

`node bench/deterministic.ts` measures everything that is the same on any
machine and writes `results/deterministic.json` through `BenchResults`. It times
nothing. The committed file must be diff-clean: regenerate it whenever a library
version, the corpus, the language roster, a feature set, anything in an adapter
(its note and footnotes included), Vite, esbuild, or a dependency the lockfile
installs for a library changes, and commit the result. Regenerate it on the Node
version CI pins: the compressed sizes come from the zlib and brotli inside Node,
and the retained heaps from its V8.

On a Node of another minor version or architecture than the heaps were read on,
`--check` keeps the committed heaps, prints that it skipped them, and checks the
rest. On a matching one it compares the heaps within a tolerance
(`heap_readings_agree`) and the rest exactly; a change smaller than the
tolerance isn't recorded until it, with later ones, exceeds it.

Vite builds the site and the measured bundles alike, and `esbuild` is a
devDependency of its own because it minifies them: an upgrade of Vite (and so
Rolldown) or of esbuild changes the committed sizes, so regenerate the
deterministic file. For esbuild, run `npm run corpus:stress` first: it rewrites
the derived stress inputs, which the deterministic file measures.

There is one source for each number: cell numbers come from `check_output` in
the process that measured the cell and must equal the file's, and bundle sizes,
install footprints, retained heaps, and compressed HTML sizes come from the
file. The smoke run is therefore also a check of the committed file against
every real process, when the file describes the run (`carry_deterministic`): the
same library versions, install closures, corpus, and feature sets, and heaps
read on a Node of the same minor version and architecture. It checks each
process's exclusion, token count, and output size. The compressed sizes are not
compared: the raw size is, and the install closure pins every package that
renders the HTML. When the file doesn't describe the run, a smoke run, a
filtered run, or a calibration says why and compares nothing with it, and a full
run with no filters is refused, `--plan` included.

## Timed harness

The anchor follows Twinkleplop's comparison harness (MIT), and the timing engine
is adapted from it; a process per library, rather than per cell, is a change
made here. The credit is in the README and in the doc comments of
`bench/run.ts`, `bench/cell.ts`, `bench/measure.ts`, and `bench/anchor.ts`, the
last of which is a port. Statistics come from fuz_util's `stats.js` and terminal
formatting from its `time.js`. Its `BenchmarkStats` and `benchmark_format_*`
don't fit: they drop outliers and report a mean over many samples, and here a
sample is a whole round and the rounds are few.

**One process, one library.** Every number is one library alone in a fresh
process, so the roster can't move another library's number. Don't pin V8's heap
with flags to tame this: the defaults are what a consumer gets. Only the
retained heap (`bench/heap.ts`) pins flags, for its reading alone.
`load_adapter` imports only the one adapter module, so the process's memory is
that library's too. Never import `bench/libraries.ts` from `bench/cell.ts`.

**No full collection is forced between rounds**, only a minor one. A forced full
collection puts some libraries through a race each round, as `bench/measure.ts`
describes. Don't give `MeasureDeps` a full collector without measuring the
roster under both methods. When a full collection the engine runs on its own
slows a library, the numbers show it, and it is the library's to fix: report it.

A change of method is recorded by hand, in the same edit. Change the
`run.collection` literal (`'minor'`) in the schema and in `bench/run.ts`, so a
full run, `--plan` included, refuses a calibration taken by another method (exit
2) until the machine is calibrated again. The committed runs stop parsing too,
so `gro check` and the site's build fail until a run by the new method replaces
`results/latest.json`. Never accept both literals to keep them: an old
calibration would then be carried. Raise `JOURNAL_VERSION` in
`bench/journal.ts`, so a run never resumes a journal measured the other way.

The rewarm (`FULL_PARAMS` in `bench/run_options.ts`, which says how it was
sized) is long enough for every library in the roster to recover from a full
collection. Don't shorten it without checking the slowest recoverer: a library
still recovering when its batch is timed reads slow. A library whose one call
already takes that long gets no rewarm, on purpose: the batch before keeps it
warm, and a rewarm would only repeat that call.

- `read_commit` runs in `plan_run`, before any anchor reading, on purpose: the
  anchor reads several percent slower after a process's first spawn, so every
  reading must come after one.
- `diff_journal_header` compares every field but `generated_at`, and any
  difference refuses the resume by name. Add a field there whenever something
  new can change what is measured; a test fails if a header field goes
  uncompared.
- `select_attempt` keeps the attempt with the lowest spread, the earliest on a
  tie, and never looks at the times: selecting on speed would bias retried
  numbers toward fast and favor whichever library is noisier.
- Each arm of a calibration is retried on its own, by a rule that reads only
  that arm's rounds, never the distance between the arms. Retrying both arms
  together on their pooled spread would select for the arms agreeing, which is
  the thing being measured.

**Cold start** (`bench/coldstart.ts`, with the processes run by `bench/run.ts`).
The scenario set and method generalize Twinkleplop's cold-start harness (MIT,
credited in the README and the module's doc comment).

- **Through `bundle_entry`, never the adapter modules**: the fuz_code and
  Twinkleplop adapters import every language statically, which would charge a
  library for languages the scenario doesn't load.
- **The process is a generated module** (`to_startup_child_source`), run with no
  flags. Never add harness imports, flags, or work before the clock to it:
  `bare` is that module with no import, and is what a reader subtracts.
- **A process the machine ended never excludes a library**: one ended by a
  signal or an exit code past 128 fails the run, which stays resumable. Only a
  process that fails on its own, or whose output fails the check, excludes the
  library from the scenario.
- **No retries**, deliberately: a disturbance lands on one sample of every
  scenario, the median sets it aside, and re-sampling one scenario later would
  take it out of the interleaving. **No noise floor** either: a calibration
  plans no cold start (`run_measures`).

## Site

**Publishing.** A timed run never writes `results/latest.json`:
`npm run results:publish -- <file>` (`bench/publish.ts`) copies a publishable
run there, as `results/README.md` says. Keep that page in step with the harness:
`src/test/docs_publish.test.ts` checks the scripts, flags, and thresholds it
quotes.

`results/latest.json` must pass `bench_results_is_publishable`, with no
exception. A drifted run is measured again, never rendered under a warning. The
site's build also holds the published run against `results/deterministic.json`:
when no version, install closure, corpus, or bundler moved between them
(`find_moved_since`), a deterministic number that differs fails the build,
except a retained heap: one beyond the tolerance renders the run as a snapshot,
since a Node upgrade moves it. When something has moved, the run is rendered as
a snapshot too, and `Provenance.svelte` prints what moved. A changed feature set
or adapter alone (its `bundle_entry`, its output, or the languages it claims)
moves none of those, so it fails the build too.

**Loading.** Only the server loads read a results file, with `node:fs`, at build
time (`src/lib/server/site_results_load.ts`). So no results file, no fixture,
and no schema is in the client bundle: a page gets the validated data its load
returns. Keep it that way: modules a page imports take `import type` from
`results_schema.ts`, and `src/test/site_imports.test.ts` fails on a runtime
import of the schema, of `bench/`, of a JSON file, or of a server module from
anything but a server load.

**The fixture** is read only when `site_fixture_is_enabled(process.env)`, which
is exactly `BENCH_RESULTS_FIXTURE=1`. Then `FixtureBanner.svelte` marks every
page. Never render fixture numbers any other way.

**Rules the tables hold to:**

- **Unsupported, excluded, none, and unmeasured are entries, never numbers.**
  Only a `value` entry enters a ratio or a mean.
- **A geometric mean covers only the rows complete for every selected library**
  (`matrix_row_is_complete`), and its note says how many of how many.
- **A number that can't be ranked never hands "best" to the runner-up.** A value
  that isn't positive, or one marked `unranked`, has no ratio, and its row is
  left out of the mean.
- **Sources are never pooled in a mean.** A home input is keyed by its owner
  (`to_source_key`), so a group, a summary, and a filter always name whose home
  turf it is.
- **One color scale** (`ratio.ts`). The color tints the cell, and the ratio is
  always printed beside the number, so color is never the only signal. A ratio
  that is only a lower bound never takes the color of a number level with the
  baseline (`to_ratio_display_color`). The token and output tables turn the tint
  off: a smaller count is not a better one, and smaller compressed HTML is not
  either (inline styles carry the theme a classed output leaves to a
  stylesheet). The install table turns it off too: a footprint is everything a
  package ships, every language and theme included, not what a page loads.
- **A noise floor is a row's own** (`MatrixRow.floor`): the per-cell floor on a
  throughput cell, the geomean floor on a throughput mean and on the times the
  landing page works out from one, the check's tolerance on a compared heap row,
  and none anywhere else. Cold start has no calibrated floor and a byte count
  has no noise, so a ratio there is never marked `≈`.
- **Cold start is shown as time added over `bare`.** An addition inside the
  baseline's noise is `unranked`, and one at or under zero prints as "≈ bare",
  never as a negative time.
- **The sets are found by what they hold**, not by their ids (`find_core_set`,
  `find_single_set`, `find_timed_set`, `find_without_set`): the first language's
  cost is the single-language set less the set with none, and one more
  language's is the timed set less the one without it, both derived and never
  stored. One more language's cost is read in minified bytes only: the
  difference of two compressed bundles doesn't isolate one part, and comes out
  negative. The sum over a set is not a bundle, so its row is `compared: false`:
  no ratio, no tint.
- **A library is ranked on all it ships and holds.** "Everything loaded" is the
  JS plus the wasm binary plus the theme stylesheet, so a library whose engine
  ships as wasm is not compared on its JS alone. The retained heap's sum is
  ranked first, so neither a regexp engine (machine code) nor a wasm engine
  (external) is compared without what it holds. The external group is
  `compared: false`, since most libraries hold none there.
- **A stylesheet size is shown with the color schemes its theme covers**
  (`theme_schemes`): one with a light and a dark palette is larger than one with
  one.

**Filter state is the URL query** on `/results`. The page prerenders with the
defaults and reads `page.url.searchParams` only after it has mounted, since
reading it while prerendering throws. `decode_results_filters` never throws:
unknown keys are ignored, unknown ids dropped, and a parameter with nothing
valid falls back to its default. A filter folded under "More filters" must be in
the page's `MORE_FILTERS`, which opens the fold when one differs from its
default, so a link never narrows the view out of sight. Which groups are opened
is view state, not selection, and stays out of the URL.

**The docs read the same file.** The languages and sets tables and the inputs
table are rendered from `docs_data_context`, not written by hand. `/docs`
renders every tome inline, so the data comes from the docs layout's load, not
from a page's.

## Neutrality

The maintainer of this benchmark also maintains fuz_code, so fairness is
structural: the maintainer's library is flagged (`by_maintainer` in
`meta.libraries`), inputs are labeled by source with the neutral set primary,
adapters document their entry points for each library's maintainers to review,
and the method is published. Snippets written here are labeled `harness`, never
`neutral`. Keep site and docs copy neutral — no library gets promotional
wording.
