#!/data/data/com.termux/files/usr/bin/sh
set -eu
umask 077
cd "$(dirname "$0")"
if [ -e node_modules ] || [ -e private/config.json ]; then
 echo "Use bootstrap only in a fresh clone." >&2
 exit 1
fi
node -e "require('node:sqlite')"
fetch_pin(){
 if [ ! -e "$1.tgz" ]; then
  curl -fsSL --retry 2 "https://codeload.github.com/suisarbre/$1/tar.gz/$2" -o "$1.tgz.tmp"
  mv "$1.tgz.tmp" "$1.tgz"
 fi
}
fetch_pin node-minecraft-protocol 3473413d32ee09af55aa77579000391be3bb9753
fetch_pin minecraft-data 312f3cada17a7d9e2e1a1834fe26f17296163096
sha256sum -c hashes
npm ci --ignore-scripts --no-audit --no-fund
sh patch.sh
node test.js
mkdir -p private/auth
chmod 700 private private/auth
printf '%s\n' '{"host":"localhost","port":25565,"version":"26.3","account":"main","wake":true,"reconnect":true,"delay":10,"maxDelay":300,"level":"info","maxBytes":524288}' > private/config.json
echo "Ready for mcafk setup"
