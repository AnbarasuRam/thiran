#!/usr/bin/env bash
# Checks supabase/schema.sql against a local Postgres + PostgREST (the API layer Supabase uses).
# Needs Docker. Usage: supabase/test/check.sh [--keep]   (--keep leaves the API running on :3000)
set -euo pipefail
cd "$(dirname "$0")/.."
NET=lbm-test; PG=lbm-test-db; API=lbm-test-api
cleanup(){ docker rm -f $API $PG >/dev/null 2>&1 || true; docker network rm $NET >/dev/null 2>&1 || true; }
cleanup; docker network create $NET >/dev/null
docker run -d --name $PG --network $NET -e POSTGRES_PASSWORD=test postgres:16-alpine >/dev/null
until docker exec $PG pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done; sleep 1
docker exec -i $PG psql -q -v ON_ERROR_STOP=1 -U postgres < test/supabase-roles.sql
docker exec -i $PG psql -q -v ON_ERROR_STOP=1 -U postgres < schema.sql
docker exec -i $PG psql -q -v ON_ERROR_STOP=1 -U postgres < schema.sql   # re-running must be safe
docker run -d --name $API --network $NET -p 3000:3000 \
  -e PGRST_DB_URI=postgres://authenticator:test@$PG:5432/postgres \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon postgrest/postgrest:v12.2.3 >/dev/null
until curl -s localhost:3000/ >/dev/null; do sleep 1; done

pass=0; fail=0
expect(){ # name, expected HTTP code, method, path, [json body]
  local code; code=$(curl -s -o /tmp/lbm-body -w '%{http_code}' -X "$3" "localhost:3000/$4" \
    -H 'Content-Type: application/json' -H 'Prefer: return=minimal' ${5:+-d "$5"})
  if [[ "$code" == "$2" ]]; then pass=$((pass+1)); echo "ok   $1 ($code)"; else fail=$((fail+1)); echo "FAIL $1: got $code, want $2: $(cat /tmp/lbm-body)"; fi
}
ORDER='{"id":"LBM-ABC234","parent_name":"Test Parent","phone":"9876543210","address":"1 Main St","city":"Coimbatore","pin":"641001","child_name":"Meera","options":{"kit":"slope"},"total_inr":2900,"monthly_inr":0}'
expect "app places an order"                 201 POST  orders "$ORDER"
expect "same order number is refused"        409 POST  orders "$ORDER"
expect "app cannot set the status"           401 POST  orders "$(echo "$ORDER" | sed 's/ABC234/ABC235/; s/}$/,"status":3}/')"
expect "bad phone number is refused"         400 POST  orders "$(echo "$ORDER" | sed 's/ABC234/ABC236/; s/9876543210/12345/')"
expect "app cannot list orders"              401 GET   "orders?select=*"
expect "app cannot change an order"          401 PATCH "orders?id=eq.LBM-ABC234" '{"status":3}'
expect "app cannot delete orders"            401 DELETE "orders?id=eq.LBM-ABC234"
expect "app adds a knit sign-up"             201 POST  signups '{"kind":"knit","parent_name":"A","phone":"9876543210","child_age":"9–11 years"}'
expect "app adds a farm sign-up"             201 POST  signups '{"kind":"farm","parent_name":"B","phone":"8765432109","children":2}'
expect "unknown sign-up kind is refused"     400 POST  signups '{"kind":"spam","parent_name":"C","phone":"8765432109"}'
expect "app cannot list sign-ups"            401 GET   "signups?select=*"
docker exec $PG psql -q -U postgres -c "update orders set status=2 where id='LBM-ABC234'"
st=$(curl -s -X POST localhost:3000/rpc/order_status -H 'Content-Type: application/json' -d '{"p_id":"LBM-ABC234","p_phone":"9876543210"}')
[[ "$st" == "2" ]] && { pass=$((pass+1)); echo "ok   status lookup with the right phone ($st)"; } || { fail=$((fail+1)); echo "FAIL status lookup: $st"; }
st=$(curl -s -X POST localhost:3000/rpc/order_status -H 'Content-Type: application/json' -d '{"p_id":"LBM-ABC234","p_phone":"9000000000"}')
[[ "$st" == "null" ]] && { pass=$((pass+1)); echo "ok   status lookup with the wrong phone gives nothing"; } || { fail=$((fail+1)); echo "FAIL wrong-phone lookup: $st"; }
echo "$pass passed, $fail failed"
[[ "${1:-}" == "--keep" ]] || cleanup
[[ $fail == 0 ]]
