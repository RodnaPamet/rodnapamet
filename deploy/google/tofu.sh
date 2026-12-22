#!/usr/bin/env bash
# Runs OpenTofu in this folder, the same one everywhere. The first time it is fetched and checked.
set -euo pipefail
cd "$(dirname "$0")"

version=1.13.13
folder=${XDG_CACHE_HOME:-$HOME/.cache}/rodnapamet/tofu-$version

if [[ ! -x $folder/tofu ]]; then
  case "$(uname -sm)" in
    'Linux x86_64') computer=linux_amd64 sum=fd5382d25a14f19fd03c6190407bd1e940492b81cbf72c00a6d0743a0eba7068 ;;
    'Linux aarch64') computer=linux_arm64 sum=166c14e6ac6f13425a17f6167a2871f319ce6064c010d80b20138cc9047da235 ;;
    'Darwin arm64') computer=darwin_arm64 sum=d39cfabd01ff768439b70e4fe8b69f10ae4dd79f8ef97d4c05f0023a43e93588 ;;
    *)
      echo "This script does not know OpenTofu for $(uname -sm)." >&2
      exit 1
      ;;
  esac
  mkdir -p "$folder"
  fetched=$(mktemp -d "$folder/fetched.XXXXXX")
  trap 'rm -r "$fetched"' EXIT
  curl --fail --silent --show-error --location --retry 3 --output "$fetched/tofu.zip" \
    "https://github.com/opentofu/opentofu/releases/download/v$version/tofu_${version}_$computer.zip"
  echo "$sum  $fetched/tofu.zip" | shasum --algorithm 256 --check --quiet >&2
  unzip -q "$fetched/tofu.zip" tofu -d "$fetched"
  mv "$fetched/tofu" "$folder/tofu"
  rm -r "$fetched"
  trap - EXIT
fi

exec "$folder/tofu" "$@"
