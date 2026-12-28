#!/usr/bin/env bash
# Developer Certificate of Origin check for a pull request.
#
#   scripts/check-dco.sh <base> <head>
#
# Every commit in <base>..<head> (merges aside) must carry a
# "Signed-off-by:" line at its author's e-mail address. Prints the commits
# that lack one and how to fix them, then exits 1.
set -euo pipefail

if [ $# -ne 2 ]; then
  echo "usage: scripts/check-dco.sh <base> <head>" >&2
  exit 2
fi

missing=0
for commit in $(git rev-list --no-merges "$1..$2"); do
  email=$(git log -1 --format='%ae' "$commit")
  signoffs=$(git log -1 --format='%(trailers:key=Signed-off-by,valueonly)' "$commit")
  if ! grep -qiF -- "<$email>" <<< "$signoffs"; then
    echo "Missing sign-off: $(git log -1 --format='%h %s' "$commit")" >&2
    echo "  expected: Signed-off-by: $(git log -1 --format='%an <%ae>' "$commit")" >&2
    missing=1
  fi
done

if [ "$missing" = 1 ]; then
  cat >&2 <<'EOF'

Each commit must certify the Developer Certificate of Origin
(https://developercertificate.org) with a Signed-off-by line at the address
of its author. To add it to every commit of this pull request:

  git rebase --signoff origin/main
  git push --force-with-lease

(replace origin/main with the branch you started from, upstream/main in
most forks), and use `git commit -s` from now on.
EOF
  exit 1
fi

echo "DCO: every commit is signed off by its author"
