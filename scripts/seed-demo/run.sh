#!/bin/sh
# Fills the local BiletFlow backend (docker compose in ticketflow_backend) with mock data.
# Usage: npm run seed:demo   (env: SEED_API_CONTAINER, SEED_DB_CONTAINER, SEED_ORGANIZERS,
#        SEED_ATTENDEES, SEED_STAFF, SEED_EVENTS_PER_ORGANIZER, SEED_RANDOM)
set -eu
here=$(dirname "$0")
api=${SEED_API_CONTAINER:-biletflow-api-1}
accounts=$(mktemp)
trap 'rm -f "$accounts"' EXIT
echo "Creating demo users in $api…"
docker exec -i -e SEED_ORGANIZERS -e SEED_ATTENDEES -e SEED_STAFF "$api" python - < "$here/users.py" | tail -n 1 > "$accounts"
node "$here/seed.mjs" "$accounts"
