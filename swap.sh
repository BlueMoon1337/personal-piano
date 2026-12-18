#!/bin/sh
# Piano updater helper. Waits for Piano to quit, swaps the new app in for
# the old one, reopens it, and cleans up. If the swap fails, the old app is
# put back.
#   swap.sh <piano pid> <installed Piano.app> <new Piano.app> <temp dir>
pid="$1"; app="$2"; new="$3"; tmp="$4"

i=0
while kill -0 "$pid" 2>/dev/null && [ "$i" -lt 300 ]; do
  sleep 0.1; i=$((i + 1))
done

bak="$app.previous"
rm -rf "$bak"
if mv "$app" "$bak"; then
  if mv "$new" "$app"; then
    rm -rf "$bak"
  else
    # A move between disks that fails part-way leaves a partial copy behind;
    # remove it, or the old app would be moved inside it instead of back.
    rm -rf "$app"
    mv "$bak" "$app"
  fi
fi

[ -n "$PIANO_NO_OPEN" ] || open "$app"
rm -rf "$tmp"
