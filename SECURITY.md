# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| 1.0.0 (current app release) | ✅ Security fixes considered |
| Older releases / pre-1.0 branches | ❌ Not supported |

AdlaWatt is an academic capstone prototype. It is not a commercial product and is not maintained under an open-source license.

## Reporting a vulnerability

Please **do not** open a public issue for a security problem. Use GitHub's private vulnerability reporting instead:

1. Go to [Report a vulnerability](https://github.com/Team-AdlaWatt/AdlaWatt/security/advisories/new).
2. Include affected files/endpoints, reproduction steps, and impact.
3. Do not include real credentials, tokens, or household/user data in the report.

Reports are reviewed on a best-effort basis by the AdlaWatt Research and Development Team. Please allow reasonable time for a response before publishing details.

## Secrets and configuration

- **Never commit** `.env`, `.env.local`, API tokens, service-role keys, signing keys, or service-account JSON files. `.env*` is ignored; use [`.env.example`](.env.example) as a placeholder template.
- `EXPO_PUBLIC_*` variables are inlined into the client bundle by Expo and are therefore **public by design**. Do not place private keys in them.
- `AGENTMAIL_API_KEY` is server-only and must be set via `supabase secrets set AGENTMAIL_API_KEY=...` for the `send-alert-email` Edge Function.
- `SUPABASE_SERVICE_ROLE_KEY` and Supabase access tokens are administrative credentials. Keep them outside the repository, EAS builds, and client code; rotate any credential that may have been exposed.
- `google-services.json` is intentionally tracked because EAS reads it at build time. Its Firebase Android API key is a public client identifier, not a secret — restrict it in the Firebase console to the package `com.teamadlawatt.adlawatt` and authorized SHA-1 certificates.

## Backend access control

- Row-level security (RLS) policies are defined in `supabase/migrations/`. Do not apply `supabase db push --include-all`, which can overwrite live data.
- Admin access is role-gated (`users.role = 'admin'`) with read-only UI and admin-checked RLS/SECURITY DEFINER RPCs. Admin RLS grants are currently applied out-of-band to the live Supabase project; verify `pg_policies` and `adlawatt_is_admin` before relying on them in a new environment.
- BLE provisioning sends Wi-Fi credentials over the local `AdlaWatt-AW-01` link only — no Supabase URL, account tokens, or service keys are sent to the device.

## Dependency and CI hygiene

- CI (`.github/workflows/android.yml`) runs `npm ci`, `tsc --noEmit`, ESLint, and Jest with read-only `contents` permission.
- Keep dependencies updated via `package-lock.json` and review changes before merging.
