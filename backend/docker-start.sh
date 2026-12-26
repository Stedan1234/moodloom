#!/bin/sh
# A disk mounted by the host usually belongs to root. Hand the uploads folder
# to the unprivileged "node" user, then run everything as that user.
set -e
run='node src/db/migrate.js && exec node src/server.js' # both are safe on every boot
if [ "$(id -u)" = 0 ]; then
  mkdir -p "$UPLOADS_DIR"
  [ "$(stat -c %U "$UPLOADS_DIR")" = node ] || chown -R node:node "$UPLOADS_DIR"
  exec setpriv --reuid=node --regid=node --init-groups sh -c "$run"
fi
exec sh -c "$run"
