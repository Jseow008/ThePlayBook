# Shared by PR CI and both nightly jobs. Only the disposable loopback stack
# may supply credentials. Validate all three before appending to GITHUB_ENV.
set -euo pipefail
status_output="$(
  npx supabase status -o env \
    --override-name api.url=NEXT_PUBLIC_SUPABASE_URL \
    --override-name auth.anon_key=NEXT_PUBLIC_SUPABASE_ANON_KEY \
    --override-name auth.service_role_key=SUPABASE_SERVICE_KEY
)"
read_key() {
  printf '%s\n' "$status_output" | sed -nE "s/^$1=\"([A-Za-z0-9_.-]+)\"$/\1/p"
}

url="$(printf '%s\n' "$status_output" | sed -nE 's/^NEXT_PUBLIC_SUPABASE_URL="(.*)"$/\1/p')"
anon="$(read_key NEXT_PUBLIC_SUPABASE_ANON_KEY)"
service="$(read_key SUPABASE_SERVICE_KEY)"
if [[ "$url" != "http://127.0.0.1:54321" || "$anon" == "$service" ||
      ! "$anon" =~ ^[A-Za-z0-9_.-]+$ || ! "$service" =~ ^[A-Za-z0-9_.-]+$ ]]; then
  echo "Expected the local Supabase API and two distinct keys." >&2
  exit 1
fi
printf 'NEXT_PUBLIC_SUPABASE_URL=%s\nNEXT_PUBLIC_SUPABASE_ANON_KEY=%s\nSUPABASE_SERVICE_KEY=%s\n' \
  "$url" "$anon" "$service" >> "$GITHUB_ENV"
