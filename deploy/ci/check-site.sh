#!/usr/bin/env bash
# Checks the published site from outside, the way visitors and search engines get it:
#
#   check-site.sh https://example.uz [commit]
#
# With a commit, the site must be running that build. WWW=1 also checks that www.example.uz
# leads to the site. Prints one line per check; the exit status is 1 when any of them failed.
set -uo pipefail

base="${1:?usage: check-site.sh https://example.uz [commit]}"
base="${base%/}"
commit="${2:-}"
failed=0

ok() { echo "ok    $*"; }
bad() { echo "FAIL  $*"; failed=1; }
fetch() { curl -sS --max-time 20 "$@"; }
# Status and redirect target of an address: "302 https://example.uz/ru".
answer() { fetch -o /dev/null -w '%{http_code} %{redirect_url}' "$@" 2>/dev/null | sed 's/ $//'; }
expect() { # expect <what> <wanted> <got>
  if [ "$3" = "$2" ]; then ok "$1: $3"; else bad "$1: got '$3', expected '$2'"; fi
}
# Whether a text contains a string. Not "printf | grep -q": grep stops reading at the first
# match, and with pipefail the broken pipe would count as "not found".
has() { case "$1" in *"$2"*) return 0 ;; *) return 1 ;; esac; }

version="$(fetch "$base/api/health" 2>/dev/null | sed -n 's/.*"version":"\([^"]*\)".*/\1/p')"
if [ -z "$version" ]; then bad "the API does not answer at $base/api/health"
elif [ -n "$commit" ] && [ "$version" != "$commit" ]; then bad "the site runs build $version, expected $commit"
else ok "the API runs build ${version:0:12}"; fi

# An address without a language leads to the visitor's one. Search engines and link previews
# name no language and get Russian.
expect "/ without a language" "302 $base/ru" "$(answer "$base/")"
expect "/ for an English browser" "302 $base/en" "$(answer -H 'Accept-Language: en-US,en;q=0.9' "$base/")"
expect "/ru/ with a slash" "301 $base/ru" "$(answer "$base/ru/")"

# A page comes rendered: its text, its own address, the other languages, the data the app starts from.
page="$(fetch -f "$base/ru" 2>/dev/null)"
if [ -z "$page" ]; then
  bad "$base/ru does not answer"
else
  for mark in '<html lang="ru"' "<link rel=\"canonical\" href=\"$base/ru\">" "hreflang=\"en\" href=\"$base/en\"" "hreflang=\"x-default\" href=\"$base/\"" 'application/ld+json' 'id="about"' 'id="page-data"'; do
    if has "$page" "$mark"; then ok "/ru has $mark"; else bad "/ru lacks $mark"; fi
  done
  for file in $(grep -oE '/assets/index-[^"]*\.(js|css)' <<< "$page" | sort -u); do
    expect "$file" "200" "$(answer "$base$file")"
  done
fi
expect "/en" "200" "$(answer "$base/en")"
expect "/uz" "200" "$(answer "$base/uz")"
expect "a missing page" "404" "$(answer "$base/ru/no-such-page")"
expect "/admin" "200" "$(answer "$base/admin")"

# What search engines read first.
if has "$(fetch -f "$base/sitemap.xml" 2>/dev/null)" "<loc>$base/ru</loc>"; then ok "sitemap.xml lists $base/ru"; else bad "sitemap.xml does not list $base/ru"; fi
if has "$(fetch -f "$base/robots.txt" 2>/dev/null)" "Sitemap: $base/sitemap.xml"; then ok "robots.txt names the sitemap"; else bad "robots.txt does not name the sitemap"; fi

if [ "${WWW:-0}" = 1 ]; then
  www="${base/:\/\//://www.}"
  expect "www" "301 $base/ru" "$(answer "$www/ru")"
fi
case "$base" in
  https://*) expect "plain http" "301 $base/ru" "$(answer "http://${base#https://}/ru")" ;;
esac

exit "$failed"
