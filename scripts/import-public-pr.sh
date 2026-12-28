#!/usr/bin/env bash
# Bring a pull request of the public repository into this one, as a single
# commit that keeps its author.
#
#   scripts/import-public-pr.sh <number> [--title <subject>] [--remote <url>]
#
# Fetches the pull request and the public main branch from <remote> (default
# https://github.com/faufil/faufil.git) into refs/public-pr/<number>/, checks
# that every commit carries a Signed-off-by line at its author's address, then
# creates the branch public-pr-<number> from origin/main and applies the pull
# request's changes there (three-way, so a private file that moved since the
# last public version still merges). The result is one commit:
#   - author: the author of the pull request's first commit;
#   - every other author as a Co-authored-by line;
#   - every Signed-off-by line kept;
#   - a "Public-PR: faufil/faufil#<number>" line.
# The subject is --title, or the first commit's subject.
#
# Reads only: pushes nothing, opens no pull request, writes nothing to the
# public repository, and runs none of the pull request's code. A pull request
# that touches scripts/, deploy/, patches/, a package.json, the lockfile or a
# workflow is flagged: read it before running anything on that branch.
#
# Land the branch with a rebase merge (gh pr merge --rebase), never a squash: a
# GitHub squash makes the merging account the author.
set -euo pipefail

cd "$(dirname "$0")/.."

public_slug="faufil/faufil"

usage() {
  echo "usage: scripts/import-public-pr.sh <number> [--title <subject>] [--remote <url>]" >&2
  exit 2
}

number=""
title=""
remote="https://github.com/$public_slug.git"
while [ $# -gt 0 ]; do
  case $1 in
    --title) [ $# -ge 2 ] || usage; title=$2; shift 2 ;;
    --remote) [ $# -ge 2 ] || usage; remote=$2; shift 2 ;;
    -*) usage ;;
    *) [ -z "$number" ] || usage; number=$1; shift ;;
  esac
done
[[ "$number" =~ ^[1-9][0-9]*$ ]] || usage

fail() { echo "FAIL: $1" >&2; exit 1; }

branch="public-pr-$number"
head_ref="refs/public-pr/$number/head"
main_ref="refs/public-pr/$number/main"
msg_file=$(git rev-parse --path-format=absolute --git-path "PUBLIC_PR_${number}_MSG")

git diff --quiet && git diff --cached --quiet || fail "uncommitted changes here; commit or set them aside first"
if git show-ref --verify --quiet "refs/heads/$branch"; then
  fail "branch $branch already exists (git branch -D $branch to start over)"
fi

git fetch --no-tags -q "$remote" "+refs/pull/$number/head:$head_ref" "+refs/heads/main:$main_ref" \
  || fail "cannot fetch pull request #$number from $remote"
git fetch --no-tags -q origin main || fail "cannot fetch origin main"

base=$(git merge-base "$head_ref" "$main_ref") || fail "pull request #$number shares no history with the public main"
commits=$(git rev-list --reverse --no-merges "$base..$head_ref")
[ -n "$commits" ] || fail "pull request #$number has no commit of its own"

# Developer Certificate of Origin: same rule as the public CI.
unsigned=0
for commit in $commits; do
  email=$(git log -1 --format='%ae' "$commit")
  signed=$(git log -1 --format='%(trailers:key=Signed-off-by,valueonly)' "$commit")
  if ! grep -qiF -- "<$email>" <<< "$signed"; then
    echo "Missing sign-off: $(git log -1 --format='%h %s (%an <%ae>)' "$commit")" >&2
    unsigned=1
  fi
done
[ "$unsigned" = 0 ] || fail "pull request #$number refused: every commit needs a Signed-off-by at its author's address (git commit -s)"

# Authors in order of first commit; the first one authors the import. Plain
# strings rather than arrays: macOS still ships bash 3.2.
people=""
seen=""
add_person() { # "Name <email>"
  local key
  key=$(printf '%s' "$1" | sed -n 's/.*<\(.*\)>.*/\1/p' | tr '[:upper:]' '[:lower:]')
  [ -n "$key" ] || return 0
  ! grep -qxF -- "$key" <<< "$seen" || return 0
  seen+="$key"$'\n'
  people+="$1"$'\n'
}
signoffs=""
for commit in $commits; do
  add_person "$(git log -1 --format='%an <%ae>' "$commit")"
  while IFS= read -r co; do
    [ -z "$co" ] || add_person "$co"
  done < <(git log -1 --format='%(trailers:key=Co-authored-by,valueonly)' "$commit")
  while IFS= read -r so; do
    [ -z "$so" ] || grep -qxF -- "$so" <<< "$signoffs" || signoffs+="$so"$'\n'
  done < <(git log -1 --format='%(trailers:key=Signed-off-by,valueonly)' "$commit")
done
author=$(head -n 1 <<< "$people")

first=$(head -n 1 <<< "$commits")
[ -n "$title" ] || title=$(git log -1 --format='%s' "$first")
{
  echo "$title"
  echo
  echo "Commits of $public_slug#$number:"
  for commit in $commits; do
    echo "- $(git log -1 --format='%h %s' "$commit")"
  done
  echo
  echo "Public-PR: $public_slug#$number"
  printf '%s' "$people" | sed '1d; s/^/Co-authored-by: /'
  printf '%s' "$signoffs" | sed 's/^/Signed-off-by: /'
} > "$msg_file"

sensitive=$(git diff --name-only "$base" "$head_ref" \
  | grep -E '^(scripts|deploy|patches|\.github/workflows)/|(^|/)package\.json$|^pnpm-lock\.yaml$' || true)
if [ -n "$sensitive" ]; then
  cat >&2 <<EOF

!!! ============================================================== !!!
!!!  Pull request #$number touches files that run code:
$(sed 's/^/!!!    /' <<< "$sensitive")
!!!  Read them before any install, build or test on $branch.
!!! ============================================================== !!!

EOF
fi

git switch -q -c "$branch" origin/main
if ! git diff --binary "$base" "$head_ref" | git apply --3way --whitespace=nowarn; then
  cat >&2 <<EOF

Conflict: pull request #$number does not apply cleanly on origin/main.
The branch $branch stays checked out, with the conflicts marked in the files
listed above. To finish:
  1. resolve each file, then git add it;
  2. git commit --author="$author" -F $msg_file
To give up instead: git switch - && git branch -D $branch
EOF
  exit 1
fi
git diff --cached --quiet && fail "pull request #$number changes nothing on origin/main (already imported?)"

git commit -q --author="$author" -F "$msg_file"
rm -f "$msg_file"

echo "Branch $branch: one commit on origin/main, author $author."
git log -1 --format='%n%B' | sed 's/^/  /'
echo "Nothing pushed. Next: review, push $branch, open a pull request, land it with a rebase merge."
