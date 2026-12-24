#!/data/data/com.termux/files/usr/bin/bash
set -eu
case ${1:-} in
 set) [[ -t 0 ]] || exit 1
  read -r -s -p 'Discord webhook URL (hidden): ' url
  printf '\n'
  printf '%s' "$url" | node discord.js
  unset url;;
 remove) node discord.js remove;;
 *) echo 'Use mcafk webhook set or mcafk webhook remove';;
esac
