set -eu
sha256sum -c hashes
d=node_modules/minecraft-data
tar xzf minecraft-data.tgz --strip-components=1 -C "$d/minecraft-data" --wildcards '*/data/*'
(cd "$d"; node bin/generate_data.js)
node -e "console.log(require('minecraft-data')('26.3').version.version);require('minecraft-protocol').createSerializer({state:'play',version:'26.3'})"
