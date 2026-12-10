# Supabase security audit — 10 December 2026

## Identity model

The app uses Supabase Auth with Google OAuth. The database now has a `public.is_google_authenticated()` helper that requires a non-null auth UID and a Google provider in JWT app metadata. It rejects anonymous Auth users and non-Google providers.

The live Auth user metadata aggregate showed Google as the provider for the project's existing users. The helper was tested with synthetic JWT claims:
- Google provider claim: accepted.
- Anonymous provider claim: rejected.

## Question-paper uploads

- The `question-papers` bucket remains public for viewing published papers.
- Uploads require a Google-authenticated identity.
- Storage object path must begin with the uploader's own Auth UID.
- Only PDF, JPG/JPEG, PNG and WEBP extensions/MIME types are allowed.
- Bucket upload limit is 50 MiB.
- Metadata insertion requires the same uploader UID, an owned UID folder, non-empty subject/file names, and a MIME/extension match.
- Metadata and file deletion are limited to Google-authenticated paper administrators.

Negative tests:
- Direct Storage INSERT as the `anon` database role was rejected by RLS.
- Storage INSERT with an anonymous Supabase Auth claim while using the `authenticated` database role was also rejected by RLS.
- Anonymous question-paper metadata INSERT privilege is absent.

Important implementation detail: the managed Storage table still reports an INSERT table grant for the `anon` database role because its owner is Supabase's internal Storage admin role. The RLS policy is the enforcement boundary: it targets authenticated users, requires the Google identity helper, and requires the user's UID folder. Both anonymous test attempts were rejected. Do not interpret the table grant alone as successful upload access.

## Student records and overrides

- RLS is enabled on every table in the public schema.
- `student_academic_records` SELECT/INSERT/UPDATE policies require Google identity and `user_id = auth.uid()`.
- Anonymous SELECT privilege on `student_academic_records` was revoked.
- Personal subject-credit overrides are restricted to the matching Google user.
- Catalogue admin membership and paper admin membership are readable only by the matching Google user.
- Public SELECT remains enabled for the shared academic catalogue and published question-paper metadata.

## Catalogue publishing

- Catalogue-admin checks are SECURITY INVOKER and require Google identity.
- The internal RLS event-trigger function remains SECURITY DEFINER but is not executable by anon or authenticated users; only the internal service role can execute it.
- Regulation publishing now uses a SECURITY INVOKER RPC. It validates Google identity, JNTUACEP college, regulation code/year, branch and semester IDs, unique subject names, credit ranges, and subject types. Regulation plus subject rows are inserted in one transaction, so a subject failure cannot leave an empty published regulation.

## Remaining advisory

Supabase's security advisor still reports **Leaked Password Protection Disabled**. The app's sign-in UI uses Google OAuth and does not offer password login, but the Auth dashboard setting remains a project-level recommendation. The connected Supabase database tools do not expose the Auth security settings needed to toggle this option; enable it manually in Supabase Dashboard → Authentication → Settings → Password Security if password-based Auth is enabled.

## Performance advisories

The previous multiple-permissive-policy warnings were eliminated by splitting catalogue admin write policies by action and retaining a single public SELECT policy. Three unused-index INFO advisories remain; they are non-blocking and should be reviewed after real query traffic is collected rather than dropped blindly because two support foreign-key access paths.
