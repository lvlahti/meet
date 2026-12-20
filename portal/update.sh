#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ${1:-} = --whiteboard ]]; then export MEET_BOARD=1; shift; fi
bash jitsi.sh "${1:-89.33.103.18}"
bash activate.sh
