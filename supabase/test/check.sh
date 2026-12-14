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
# Wait until the API has loaded the tables (it answers 503 until then).
until [[ "$(curl -s -o /dev/null -w '%{http_code}' localhost:3000/)" == 200 ]]; do sleep 1; done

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
expect "a sign-up without a child's age"     201 POST  signups '{"kind":"clay","parent_name":"A","phone":"9876543210"}'
expect "app adds a farm sign-up"             201 POST  signups '{"kind":"farm","parent_name":"B","phone":"8765432109","children":2}'
expect "app adds a connection request"      201 POST  signups '{"kind":"connect","parent_name":"D","phone":"9876543211","path":"wood","pin":"641004"}'
expect "bad PIN code is refused"            400 POST  signups '{"kind":"connect","parent_name":"E","phone":"9876543212","path":"wood","pin":"12"}'
expect "unknown sign-up kind is refused"     400 POST  signups '{"kind":"spam","parent_name":"C","phone":"8765432109"}'
expect "app cannot list sign-ups"            401 GET   "signups?select=*"
SPEC='{"id":"LBM-SPC234","spec_code":"MS-ABC234","parent_name":"Test Parent","phone":"9876543210","pin":"641004","send_to":"maker","title":"Writing desk","options":{"level":"cut"},"pack":{"pieces":[]},"design_code":"LBM1.abc_-"}'
expect "app sends a build kit pack"          201 POST  spec_requests "$SPEC"
expect "pack cannot set its status"          401 POST  spec_requests "$(echo "$SPEC" | sed 's/SPC234/SPC235/; s/}$/,"status":2}/')"
expect "bad design code is refused"          400 POST  spec_requests "$(echo "$SPEC" | sed 's/SPC234/SPC236/; s/LBM1.abc_-/<script>/')"
expect "unknown recipient is refused"        400 POST  spec_requests "$(echo "$SPEC" | sed 's/SPC234/SPC237/; s/"maker"/"anyone"/')"
expect "app cannot list pack requests"       401 GET   "spec_requests?select=*"
expect "pack status needs the phone"         200 POST  rpc/spec_request_status '{"p_id":"LBM-SPC234","p_phone":"9876543210"}'
MAKER='{"name":"Murugan","craft":"wood","craft_note":"Furniture carpenter","area":"RS Puram","pin":"641002","phone":"9876543299","about":"30 years of furniture.","agreed_code":true}'
expect "a maker joins"                       201 POST  makers "$MAKER"
expect "a maker cannot approve themselves"   401 POST  makers "$(echo "$MAKER" | sed 's/}$/,"approved":true}/')"
expect "a maker must agree to the code"      400 POST  makers "$(echo "$MAKER" | sed 's/"agreed_code":true/"agreed_code":false/')"
expect "app cannot list makers"              401 GET   "makers?select=*"
expect "connection request names a maker"    201 POST  signups '{"kind":"connect","parent_name":"F","phone":"9876543213","path":"wood","pin":"641004","maker_id":1}'
near(){ curl -s -X POST localhost:3000/rpc/makers_near -H 'Content-Type: application/json' -d "$1"; }
check(){ if [[ "$2" == "$3" ]]; then pass=$((pass+1)); echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1: got $2"; fi; }
check "unapproved makers stay hidden" "$(near '{"p_pin":"641004"}')" "[]"
docker exec $PG psql -q -U postgres -c "update makers set approved=true where id=1"
got=$(near '{"p_pin":"641004"}')
check "approved maker is found nearby" "$(echo "$got" | grep -o '"name":"Murugan"')" '"name":"Murugan"'
check "search never shows a phone number" "$(echo "$got" | grep -c 9876543299 || true)" "0"
check "a far-away PIN finds nobody" "$(near '{"p_pin":"600001"}')" "[]"
check "craft filter works" "$(near '{"p_pin":"641004","p_craft":"clay"}')" "[]"
docker exec $PG psql -q -U postgres -c "update orders set status=2 where id='LBM-ABC234'"
st=$(curl -s -X POST localhost:3000/rpc/order_status -H 'Content-Type: application/json' -d '{"p_id":"LBM-ABC234","p_phone":"9876543210"}')
[[ "$st" == "2" ]] && { pass=$((pass+1)); echo "ok   status lookup with the right phone ($st)"; } || { fail=$((fail+1)); echo "FAIL status lookup: $st"; }
st=$(curl -s -X POST localhost:3000/rpc/order_status -H 'Content-Type: application/json' -d '{"p_id":"LBM-ABC234","p_phone":"9000000000"}')
[[ "$st" == "null" ]] && { pass=$((pass+1)); echo "ok   status lookup with the wrong phone gives nothing"; } || { fail=$((fail+1)); echo "FAIL wrong-phone lookup: $st"; }
echo "$pass passed, $fail failed"
[[ "${1:-}" == "--keep" ]] || cleanup
[[ $fail == 0 ]]
