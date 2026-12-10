# Official curriculum source register and remaining catalogue plan

Audit date: 10 December 2026
Scope: JNTUACEP B.Tech R20 and R23; branches CE, EEE, ECE, ME and CSE; semesters 1-1 through 4-2. R26 is intentionally excluded.

## Verified official department index pages

- Civil: https://jntuacep.ac.in/departments/dept-of-civil/syllabus.php
- EEE: https://jntuacep.ac.in/departments/dept-of-eee/syllabus.php
- ECE: https://jntuacep.ac.in/departments/dept-of-ece/syllabus.php
- Mechanical: https://jntuacep.ac.in/departments/dept-of-mech/Under_graduate_syllabus.php
- CSE: https://jntuacep.ac.in/departments/dept-of-cse/syllabus.php

Each department page lists R20 and R23 course-structure/syllabus resources. The exact linked documents, not generic JNTUA college documents, must be used for department-specific subjects.

## Documents successfully identified/read during this pass

- CSE R20 full course structure: https://jntuacep.ac.in/departments/dept-of-cse/cse_syllabus_full.pdf
- Mechanical R20 full course structure: https://www.jntuacep.ac.in/departments/dept-of-mech/Mech_R20_Full_Course_Structure_Syllabus%5B1%5D.pdf
- CSE R23 course structure: https://jntuacep.ac.in/departments/dept-of-cse/R23%20Course%20Structure.pdf
- ECE-hosted JNTUA R23 revised engineering curriculum: https://jntuacep.ac.in/departments/dept-of-ece/JNTUA%20-%20UG%20Programmes%20-%20B.Tech.%20-%20R23%20-%20Course%20Structure%2031.08.2023.pdf
- EEE R23 first-year syllabus: https://jntuacep.ac.in/departments/dept-of-eee/R23%20Syllabus.pdf
- ECE R23 first/second-year syllabus: https://jntuacep.ac.in/departments/dept-of-ece/ECE%20I%20%26%20II%20year%20R23%20Syllabus.pdf

## Important source-quality finding

The R23 revised engineering curriculum is a generic group-based curriculum. Its group A/B tables provide some common first-year titles and credits, but later semester tables contain blank course-title cells for branch-specific subjects. The CSE R23 course-structure PDF also has blank subject-title cells for multiple second-year entries. A blank cell is not a subject name.

Therefore:
- Do not fill a blank course title with a guess.
- Do not create a combined “Data Structures / Electrical Circuit Analysis” row as if it were one selectable subject for every branch.
- Do not treat every elective option as a separate required row.
- Do not add zero-credit audit courses to the SGPA subject catalogue.
- Keep OE/PE as one fixed-credit slot per official course structure.
- Keep the official 4-2 project as exactly one row with its official credit value.

## Live database snapshot before further imports

The current live database has 80 possible regulation/branch/semester groups (2 regulations × 5 branches × 8 semesters).

- R20: 30 populated groups, 10 empty groups.
- R23: 3 populated groups, 37 empty groups.
- Total: 33 populated, 47 empty.
- R23 CSE 1-1 and 1-2 rows align to the generic Group A totals (19.5 and 20.5 credits) in the official R23 structure.
- R23 CSE 2-1 and 2-2 are still unpopulated; the generic course-structure file has blank titles for several rows, so department-specific course names/codes are required before import.

This is a live database count, not a claim that every populated group has passed a line-by-line official PDF audit.

## Remaining work

1. Acquire and parse the department-specific official R20/R23 structure and syllabus PDFs for all five branches.
2. Build a normalized staging dataset with source URL, source page, semester, subject code, title, credits, category/type and confidence.
3. Compare every populated DB row against its official PDF; correct only proven mismatches.
4. Populate only fully verified empty groups, using a transaction and duplicate guards.
5. Run SQL checks for missing groups, duplicates, zero credits, elective-slot rules, lab rows, 4-2 project count/credits and semester totals.
6. Commit the final source dataset, SQL migration/import script and audit report to GitHub.

## Explicit blockers

Some official PDF links on the department pages intermittently return inaccessible responses through automated retrieval. Search-indexed snippets are insufficient for a full subject import. Any group whose source cannot be read end-to-end stays marked pending rather than being populated from guesses.

## Follow-up live audit and publishing fix (10 December 2026)

A second live SQL audit reconfirmed the 80 target groups and 33 populated groups / 47 empty groups. The detailed distribution is:

- R20: CE 4/8, CSE 8/8, ECE 8/8, EEE 2/8, ME 8/8 populated.
- R23: CSE 3/8 populated (1-1, 1-2 and 4-2); CE, EEE, ECE and ME 0/8.
- No duplicate active subject names were found within the same regulation/branch/semester.
- No active rows had blank subject names, zero credits or missing subject types.
- The four populated 4-2 groups (R20 CSE/ECE/ME and R23 CSE) each contain exactly one Project Work row at 12 credits. R23 CSE's project code is currently NULL because the earlier RPC dropped codes.

### Bug fixed: subject codes lost during the V4 publish flow

The V4 regulation wizard previously extracted a course code from a PDF but discarded it, did not provide a subject-code field for manual entry, and sent no subject_code in the publish payload. The database RPC also inserted NULL for every subject_code.

Fixed in this pass:
- V4 subject rows now include an optional subject-code field.
- PDF extraction carries the detected code into the editable row.
- Publish payload includes subject_code and rejects duplicate codes within the same branch/semester.
- The live SECURITY INVOKER RPC now validates optional codes (maximum 32 characters) and persists them.
- Existing rows were not modified or backfilled; the R23 CSE 4-2 code remains unverified and NULL until the official branch PDF is read.

Migration applied to the live database and committed at:
`supabase/migrations/20261210103930_preserve_subject_codes_in_regulation_publish.sql`

GitHub code commit for the V4 wizard: `7c6989695c6bfc16cb28b10d51706328ff2bcb69`
Migration-file commit: `028f4ac87942b825dce107950b8889e07dbf47e2`

### Security audit update

Live RLS policy inspection confirmed:
- Student academic records: Google-authenticated owner-only SELECT/INSERT/UPDATE.
- Personal credit overrides: Google-authenticated owner-only SELECT/INSERT/UPDATE/DELETE.
- Academic catalogue: public read; Google-authenticated contributors can insert only under their own JNTUACEP regulation; catalogue admins retain controlled update/delete.
- Question-paper metadata: public read; Google-authenticated upload requires uploader UID and UID-prefixed storage path; delete is restricted to Google paper admins.
- Storage objects in question-papers: Google-authenticated upload requires UID folder and allowed file extension; delete is restricted to Google paper admins.
- Security Advisor currently reports one warning: leaked-password protection is disabled. This is an Auth dashboard setting, not safely changeable through the current database migration.

This is a policy-definition audit, not a complete two-account browser penetration test. The live site and PWA user flows still require end-to-end verification.

### UI and installed-PWA follow-through

- The regulation modal now visibly labels the optional Subject code column and the wizard has four matching columns.
- The regulation/year placeholders now reflect the active R20/R23 scope instead of suggesting R26.
- Service-worker cache version advanced from v6 to v7 so the updated HTML, wizard and RPC client are refreshed for installed PWA users.
- Related commits: `21e86e34fd8e7f8930c18f738c3520cac882b186` (modal table and placeholders), `775745ab7f150529904e44d8c28bd2c908e6265f` (PWA cache v7).
- PDF import now groups extracted text by visual baseline and sorts text by horizontal position before parsing. This preserves likely table rows instead of joining every PDF text item into one page-wide line. Imported results remain review-required; unusual PDF layouts still need manual correction.
- Follow-up commits: `327ac1c45c305faf28e72d6d99386631247b3bef` (PDF row grouping), `5b7093f4f353d77d086f7a3cb7e243eff375d311` (PWA cache v8).
