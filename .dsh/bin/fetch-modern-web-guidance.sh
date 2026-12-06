#!/usr/bin/env bash
# Install the Modern Web Guidance suite (GoogleChrome) for both harnesses.
#
# The suite is a single skill — SKILL.md + 211 guides + a search/retrieve/
# legacy-scan CLI — that steers agents toward modern web platform APIs instead
# of legacy patterns. It is third-party and ~14 MB (most of it the vector index),
# so it is fetched, never committed, exactly like the blog suite.
#
# DSH scans only direct children of a skill root and .opencode/vendor/ is
# gitignored, so this script does four things:
#   1. download the pinned tarball and verify its SHA-256
#   2. extract skills/modern-web-guidance into .opencode/vendor/
#   3. copy the upstream LICENSE + THIRD_PARTY_NOTICES next to it
#   4. create the .dsh/skills/modern-web-guidance alias (gitignored)
#
#   bash .dsh/bin/fetch-modern-web-guidance.sh           # install or verify
#   bash .dsh/bin/fetch-modern-web-guidance.sh --force   # re-download
#   bash .dsh/bin/fetch-modern-web-guidance.sh --check   # exit 1 if missing
#
# Version is pinned, not @latest: the CLI, guides, and legacy rules must agree,
# and an upstream change should arrive as a reviewed bump (docs/process/development.md).
set -euo pipefail

VERSION="1.0.2"
SHA256="8c346df178c96284a6516920e182f70789d4641f0fb8acb221364259536c500d"
# Tarball URL is stable for a published version; the digest above is the guard.
URL="https://registry.npmjs.org/modern-web-guidance/-/modern-web-guidance-${VERSION}.tgz"

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
vendor="$root/.opencode/vendor/modern-web-guidance"
skill="$vendor/skills/modern-web-guidance"
link="$root/.dsh/skills/modern-web-guidance"
link_target="../../.opencode/vendor/modern-web-guidance/skills/modern-web-guidance"

is_installed() {
  [ -f "$skill/SKILL.md" ] \
    && [ -f "$skill/modern-web.mjs" ] \
    && [ -f "$skill/gen/guide-chunks.json.gz" ] \
    && [ -f "$skill/guides/html/html.md" ] \
    && [ -f "$link/SKILL.md" ]
}

case "${1:-}" in
  --check)
    if is_installed; then
      echo "modern-web-guidance ${VERSION}: installed ($(find "$skill/guides" -name '*.md' | wc -l | tr -d ' ') guides)"
      exit 0
    fi
    echo "modern-web-guidance: not installed — run: bash .dsh/bin/fetch-modern-web-guidance.sh" >&2
    exit 1
    ;;
  --force) force=1 ;;
  "") force=0 ;;
  *)
    echo "usage: $0 [--force|--check]" >&2
    exit 2
    ;;
esac

if [ "$force" -eq 0 ] && is_installed; then
  echo "modern-web-guidance ${VERSION}: already installed — nothing to do (--force to re-download)"
  exit 0
fi

command -v curl >/dev/null 2>&1 || {
  echo "curl is required to download the suite" >&2
  exit 1
}
command -v sha256sum >/dev/null 2>&1 || {
  echo "sha256sum is required to verify the download" >&2
  exit 1
}

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "downloading modern-web-guidance ${VERSION}…"
curl -sSLf --retry 3 --retry-delay 1 -o "$tmp/pkg.tgz" "$URL"

actual="$(sha256sum "$tmp/pkg.tgz" | cut -d' ' -f1)"
if [ "$actual" != "$SHA256" ]; then
  echo "sha256 mismatch for $URL" >&2
  echo "  expected $SHA256" >&2
  echo "  actual   $actual" >&2
  echo "Refusing to install an unverified tarball. Bump VERSION and SHA256 together." >&2
  exit 1
fi

mkdir -p "$tmp/out"
tar xzf "$tmp/pkg.tgz" -C "$tmp/out" package/skills/modern-web-guidance package/LICENSE package/THIRD_PARTY_NOTICES

rm -rf "$vendor"
mkdir -p "$vendor/skills" "$root/.dsh/skills"
mv "$tmp/out/package/skills/modern-web-guidance" "$vendor/skills/modern-web-guidance"
cp "$tmp/out/package/LICENSE" "$vendor/LICENSE"
cp "$tmp/out/package/THIRD_PARTY_NOTICES" "$vendor/THIRD_PARTY_NOTICES"

# DSH sees direct children only, so the skill root itself is aliased, not a parent.
ln -sfn "$link_target" "$link"

if ! is_installed; then
  echo "install finished but verification failed — inspect $vendor" >&2
  exit 1
fi

echo "installed modern-web-guidance ${VERSION}: $(find "$skill/guides" -name '*.md' | wc -l | tr -d ' ') guides"
echo "  skill:  $skill"
echo "  alias:  $link"
echo "  run:    bash .dsh/bin/mwg search \"animate dialog modal\""
