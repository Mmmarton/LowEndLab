#!/usr/bin/env sh
# Run every browser smoke suite. Screenshots land in .shots/
cd "$(dirname "$0")/../.."
for s in smoke:%23practice library:%23library progressions:%23progressions suggest:%23practice check:%23check:12000 transcribe:%23transcribe:11000 visual:%23practice learn:%23learn:40000 guitar:%23practice:9000 layout:%23practice:12000 pagescroll:%23practice:24000; do
  name=${s%%:*}; rest=${s#*:}; hash=${rest%%:*}; hold=${rest#*:}; [ "$hold" = "$rest" ] && hold=6000
  printf "%-13s " "$name"
  tests/browser/run.sh "$name-steps.js" "$hash" "$PWD/.shots/$name.png" "$hold" | head -n 3 | tr '\n' ' '
  echo
done
