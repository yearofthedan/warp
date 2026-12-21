#!/bin/sh

root=$(cd "$(dirname "$0")/.." && pwd)
. "$root/scripts/_test-helpers"

make_copy
summary="$work/summary"

fake_warp() {
  mkdir -p "$copy/src"
  cat >"$copy/src/cli.ts" <<TS
import { readFileSync } from 'node:fs';
const strict = readFileSync('warp.compare.yaml', 'utf8').trim();
const out = {
  check: { findings: [{ rule: 'r', key: 'r:$1 under ' + strict, value: 1 }] },
  model: { modules: [] },
};
console.log(JSON.stringify(out[process.argv[2]]));
TS
}
commit() {
  (
    cd "$copy" || exit 1
    git add src scripts
    git commit -qm "$1"
  )
}
compare() {
  status=0
  : >"$VP_LOG"
  rm -f "$summary"
  (cd "$copy" && env -u GITHUB_BASE_REF GITHUB_STEP_SUMMARY="$summary" GITHUB_ACTIONS=true "$copy/do" compare "$@") \
    >"$work/out" 2>"$work/err" || status=$?
}

fake_warp old
echo base-config >"$copy/scripts/_compare.yaml"
commit base
git -C "$copy" update-ref refs/remotes/origin/main HEAD

compare
expect_status 0 "comparing the same warp succeeds"
expect_out 'alters no finding' "the same warp shows no difference"
if grep -q '^::notice' "$work/out"; then no "no difference gives no notice"; else ok "no difference gives no notice"; fi
expect_vp 'pnpm install --frozen-lockfile --ignore-scripts' "the base's dependencies install without scripts"

fake_warp new
echo head-config >"$copy/scripts/_compare.yaml"
compare
expect_status 0 "a difference does not fail"
expect_out '^- r:old under base-config' "the base's warp reads the base's config"
expect_out '^+ r:new under head-config' "this warp reads its own config"
expect_out '^::notice' "a difference gives a notice in CI"
if grep -q '^+ r:new' "$summary"; then ok "the report goes to the run's summary"; else no "the report goes to the run's summary"; fi

commit head
fake_warp later
commit later
git -C "$copy" update-ref refs/remotes/origin/main HEAD
git -C "$copy" checkout -q HEAD~1
compare
expect_out 'alters no finding' "a branch is compared with where it left the base"
expect_status 0 "a branch behind the base compares"

echo 'throw new Error("boom")' >"$copy/src/cli.ts"
compare
expect_status 0 "a warp that stops does not fail the build"
expect_out 'nothing was compared' "a warp that stops is reported"
expect_out 'boom' "the report says what stopped it"

commit broken
git -C "$copy" update-ref refs/remotes/origin/main HEAD
compare
expect_status 1 "a base warp that stops fails"
expect_err 'could not check its own source' "a base warp that stops says so"

compare nowhere
expect_status 1 "an unreadable base is refused"
expect_err 'nowhere is not readable' "an unreadable base is named"

finish
