set -eu
umask 077
sha256sum -c hashes
node test.js
v=$(npm view minecraft-protocol version)
d=$(npm view minecraft-data version)
echo "Published minecraft-protocol $v and minecraft-data $d"
stage=$(mktemp -d "$PWD/.stage.XXXXXX")
trap 'rm -rf "$stage"' EXIT
npm pack "minecraft-protocol@$v" --silent --ignore-scripts --pack-destination "$stage" >/dev/null
if ! tar -xOf "$stage"/minecraft-protocol-*.tgz package/src/version.js | grep -Eq "['\"]26\.3['\"]"; then
 echo 'No official 26.3 protocol support. Retaining tested pins.'
 exit 0
fi
cp test.js core.js session.js session-test.js "$stage"
(
 cd "$stage"
 echo '{"name":"mcafk","private":true}' > package.json
 npm install --save-exact --ignore-scripts --no-audit --no-fund "minecraft-protocol@$v" "minecraft-data@$d"
 node -e 'require("prismarine-auth");require("minecraft-protocol").createSerializer({state:"play",version:"26.3"})'
 node test.js
 node session-test.js
)
backup=$(mktemp -d "$PWD/.previous.XXXXXX")
cp package*.json "$backup"
mv node_modules "$backup/"
if mv "$stage/node_modules" . && cp "$stage"/package*.json . && node test.js; then
 echo "Installed tested release. Previous dependencies in $backup"
else
 if [ -d node_modules ]; then mv node_modules "$stage/rejected"; fi
 mv "$backup/node_modules" .
 cp "$backup"/package*.json .
 exit 1
fi
