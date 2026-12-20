#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
bash jitsi.sh "${1:-89.33.103.18}"
bash activate.sh
