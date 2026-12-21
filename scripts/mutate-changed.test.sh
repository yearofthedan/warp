#!/bin/sh

root=$(cd "$(dirname "$0")/.." && pwd)
. "$root/scripts/_test-helpers"

unset GITHUB_BASE_REF
make_copy
cat >>"$copy/node_modules/.bin/stryker" <<'STUB'
[ -n "${STRYKER_FAIL:-}" ] && exit 1
mkdir -p reports
printf '{"files":{"src/domain/a.ts":{"mutants":[%s]}}}' "$MUTANTS" >reports/mutation-changed.json
STUB

mutants() {
  MUTANTS=$(
    for status in "$@"; do printf '{"status":"%s"},' "$status"; done | sed 's/,$//'
  )
  export MUTANTS
}
expect_mutated() {
  expect_vp_literal "stryker run stryker.changed.config.mjs --mutate $1" "$2"
}
in_copy() { git -C "$copy" "$@"; }

mkdir -p "$copy/src/domain"
printf 'one\ntwo\nthree\nfour\n' >"$copy/src/domain/a.ts"
printf 'one\n' >"$copy/src/cli.ts"
printf 'one\n' >"$copy/src/domain/a.test.ts"
in_copy add src
in_copy commit -qm source
in_copy update-ref refs/remotes/origin/main HEAD
mutants Killed

printf 'two\n' >>"$copy/src/cli.ts"
printf 'two\n' >>"$copy/src/domain/a.test.ts"
run_copy mutate-changed
expect_status 0 "a change outside the mutated files passes"
expect_no_vp 'stryker .*' "a change outside the mutated files runs no mutants"

printf 'one\nthree\nchanged\nadded\n' >"$copy/src/domain/a.ts"
in_copy commit -qam change
run_copy mutate-changed
expect_mutated 'src/domain/a.ts:3-4' "only the added and changed lines are mutated"

printf 'uncommitted\nthree\nchanged\nadded\n' >"$copy/src/domain/a.ts"
printf 'new\n' >"$copy/src/domain/b.ts"
run_copy mutate-changed
expect_mutated 'src/domain/a.ts:1-1,src/domain/a.ts:3-4,src/domain/b.ts' "uncommitted edits and new files are mutated"

rm "$copy/src/domain/b.ts"
in_copy checkout -q -- src/domain/a.ts
in_copy checkout -q -b moved origin/main
printf 'one\ntwo\nthree\nfour\nfrom main\n' >"$copy/src/domain/a.ts"
in_copy commit -qam 'main moves on'
in_copy update-ref refs/remotes/origin/main HEAD
in_copy checkout -q main
run_copy mutate-changed
expect_mutated 'src/domain/a.ts:3-4' "a line main added after the branch left it is not mutated"

parentless=$(in_copy commit-tree -m base 'origin/main~1^{tree}')
in_copy update-ref refs/remotes/origin/main "$parentless"
run_copy mutate-changed
expect_mutated 'src/domain/a.ts:3-4' "a base fetched without its history is compared directly"

mutants Killed Killed Killed Timeout Survived
run_copy mutate-changed
expect_status 0 "80% caught passes"
expect_out 'catch 4 of 5 mutants' "the result counts the mutants caught"

mutants Killed Killed Killed Killed Killed Killed Killed Survived NoCoverage
run_copy mutate-changed
expect_status 1 "under 80% caught fails"
expect_err '77.8% is under 80%' "the failure names the score"

mutants Survived
run_copy mutate-changed
expect_status 0 "a single missed mutant passes at any score"

mutants RuntimeError Ignored
run_copy mutate-changed
expect_status 0 "a change with no valid mutant passes"
expect_out 'hold no mutants' "a change with no valid mutant says so"

STRYKER_FAIL=1
export STRYKER_FAIL
run_copy mutate-changed
expect_status 1 "a failed Stryker run fails"
expect_err 'Stryker did not finish' "a failed Stryker run says so"

in_copy update-ref -d refs/remotes/origin/main
run_copy mutate-changed
expect_status 1 "an unreadable base fails"
expect_err 'origin/main is not readable' "an unreadable base is named"

rm "$copy/node_modules/.bin/stryker"
status=0
PATH=/usr/bin:/bin "$copy/do" mutate-changed >"$work/out" 2>"$work/err" || status=$?
expect_status 1 "mutate-changed fails without stryker"
expect_err 'Run pnpm install' "mutate-changed says how to get stryker"

finish
