#!/usr/bin/env bash
set -euo pipefail
SOURCE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
PREFIX="${1:?Pass the clean installation prefix}"

[[ "$("$PREFIX/bin/oracle" --version)" == "0.25.0" ]]
bash "$SOURCE_DIR/install.sh" "$PREFIX"

node "$PREFIX/share/oracle-browseruse/patch-browseruse.mjs" --check >/dev/null
node "$PREFIX/share/oracle-browseruse/patch-power-slider.mjs" --check >/dev/null
node "$PREFIX/share/oracle-browseruse/patch-latest-label.mjs" --check >/dev/null

# Both credentials come from the runtime environment, not installation files.
set +e
missing_key_output="$(env -u BROWSER_USE_API_KEY -u BROWSER_USE_PROFILE_ID \
  "$PREFIX/bin/oracle-bu" --engine browser -p test 2>&1)"
missing_key_exit=$?
set -e
[[ "$missing_key_exit" == 2 && "$missing_key_output" == *'BROWSER_USE_API_KEY is not set'* ]]

# Installation must preserve an unrelated executable at the destination.
conflict_prefix="$(mktemp -d)"
v1_source="$(mktemp -d)"
upgrade_prefix="$(mktemp -d)"
edited_prefix="$(mktemp -d)"
v11_source="$(mktemp -d)"
v11_prefix="$(mktemp -d)"
v12_source="$(mktemp -d)"
v12_prefix="$(mktemp -d)"
trap 'rm -rf -- "$conflict_prefix" "$v1_source" "$upgrade_prefix" "$edited_prefix" "$v11_source" "$v11_prefix" "$v12_source" "$v12_prefix"' EXIT
mkdir "$conflict_prefix/bin"
printf '%s\n' 'existing oracle executable' > "$conflict_prefix/bin/oracle"
set +e
conflict_output="$(bash "$SOURCE_DIR/install.sh" "$conflict_prefix" 2>&1)"
conflict_exit=$?
set -e
[[ "$conflict_exit" == 2 && "$conflict_output" == *'already exists'* ]]
[[ "$(cat "$conflict_prefix/bin/oracle")" == 'existing oracle executable' ]]

# A machine set up with v1.0.0 upgrades in place when setup runs again.
curl -fsSL https://codeload.github.com/andreasasprou/oracle-browseruse/tar.gz/refs/tags/v1.0.0 \
  | tar -xz -C "$v1_source" --strip-components=1
bash "$v1_source/install.sh" "$upgrade_prefix" >/dev/null
[[ "$("$upgrade_prefix/bin/oracle" --version)" == "0.21.3" ]]
bash "$SOURCE_DIR/install.sh" "$upgrade_prefix" >/dev/null
[[ "$("$upgrade_prefix/bin/oracle" --version)" == "0.25.0" ]]
cmp -s "$SOURCE_DIR/checksums.json" "$upgrade_prefix/share/oracle-browseruse/checksums.json"
[[ -z "$(find "$upgrade_prefix/share" -maxdepth 1 -name '.oracle-browseruse-*')" ]]

# A v1.0.0 installation whose wrapper was edited locally is left alone.
bash "$v1_source/install.sh" "$edited_prefix" >/dev/null
printf '%s\n' '# local edit' >> "$edited_prefix/bin/oracle-bu"
set +e
edited_output="$(bash "$SOURCE_DIR/install.sh" "$edited_prefix" 2>&1)"
edited_exit=$?
set -e
[[ "$edited_exit" == 2 && "$edited_output" == *'different installation'* ]]
[[ "$("$edited_prefix/bin/oracle" --version)" == "0.21.3" ]]

# A machine set up with v1.1.0 (same Oracle version, no slider patch) gains the
# slider patch and the new wrappers when setup runs again.
curl -fsSL https://codeload.github.com/andreasasprou/oracle-browseruse/tar.gz/refs/tags/v1.1.0 \
  | tar -xz -C "$v11_source" --strip-components=1
bash "$v11_source/install.sh" "$v11_prefix" >/dev/null
[[ ! -e "$v11_prefix/share/oracle-browseruse/patch-power-slider.mjs" ]]
bash "$SOURCE_DIR/install.sh" "$v11_prefix" >/dev/null
node "$v11_prefix/share/oracle-browseruse/patch-power-slider.mjs" --check >/dev/null
cmp -s "$SOURCE_DIR/bin/oracle-bu" "$v11_prefix/bin/oracle-bu"
cmp -s "$SOURCE_DIR/checksums.json" "$v11_prefix/share/oracle-browseruse/checksums.json"

# A machine set up with v1.2.0 (GPT-6 landing page, no Latest patch) gains the
# Latest patch and the new wrappers when setup runs again.
curl -fsSL https://codeload.github.com/andreasasprou/oracle-browseruse/tar.gz/refs/tags/v1.2.0 \
  | tar -xz -C "$v12_source" --strip-components=1
bash "$v12_source/install.sh" "$v12_prefix" >/dev/null
[[ ! -e "$v12_prefix/share/oracle-browseruse/patch-latest-label.mjs" ]]
bash "$SOURCE_DIR/install.sh" "$v12_prefix" >/dev/null
node "$v12_prefix/share/oracle-browseruse/patch-power-slider.mjs" --check >/dev/null
node "$v12_prefix/share/oracle-browseruse/patch-latest-label.mjs" --check >/dev/null
cmp -s "$SOURCE_DIR/bin/oracle" "$v12_prefix/bin/oracle"
cmp -s "$SOURCE_DIR/bin/oracle-bu" "$v12_prefix/bin/oracle-bu"
! grep -q 'model=gpt-6-pro' "$v12_prefix/bin/oracle-bu"
cmp -s "$SOURCE_DIR/checksums.json" "$v12_prefix/share/oracle-browseruse/checksums.json"

echo 'Installer checks passed: version, repeat installation, patches, missing credential, existing executable preservation, upgrade from v1.0.0, v1.1.0 and v1.2.0, edited installation preserved.'
