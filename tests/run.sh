#!/bin/sh
set -eu
cd "$(dirname "$0")"
node chip_test.mjs
node link_test.mjs
