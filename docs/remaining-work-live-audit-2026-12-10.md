# JNTUA Student Hub — remaining-work audit

Audit date: 10 December 2026  
Repository: `harishparlapati-design/jntua-student-hub`  
Branch: `main`  
Live target: `https://jntuacepstudentshub.runs-at.dev/`

## Verified deployment and CI

- Latest branch head at audit time: `27c4eea23156a9a16cc221adb896b3e894cdeb50`.
- `Validate Student Hub`: completed successfully for that exact commit.
- GitHub Pages build and deployment: completed successfully for that exact commit.
- The custom domain could not be independently fetched by the available browser check, so this audit does not claim a live browser smoke test.

## Live catalogue audit

Target scope: R20/R23 × CE/EEE/ECE/ME/CSE × semesters 1-1 through 4-2 (80 combinations).

Live database result:
- R20: 30 of 40 groups populated.
  - CE 4/8
  - CSE 8/8
  - ECE 8/8
  - EEE 2/8
  - ME 8/8
- R23: 3 of 40 groups populated.
  - CSE 3/8 (1-1, 1-2 and 4-2)
  - CE, EEE, ECE and ME: 0/8 each
- Total: 33 populated groups; 47 empty groups.

Integrity checks on active catalogue rows:
- Blank subject names: 0
- Non-positive credits: 0
- Missing subject types: 0
- Duplicate subject-name groups within the same regulation/branch/semester: 0

These checks validate database consistency, not whether every existing subject is identical to the latest official PDF.

## Student profile cloud storage and access

- The `student_profile` JSONB column exists on `student_academic_records`.
- All current profile values are JSON objects (no NULL or non-object profile values found).
- RLS currently has Google-authenticated owner-only SELECT, INSERT and UPDATE policies. INSERT checks `user_id = auth.uid()`; UPDATE has both owner `USING` and `WITH CHECK`.
- This verifies policy definitions and schema, not a real two-account browser isolation test or an authenticated OAuth save/restore session.

## Supabase advisor findings

- Security: one warning remains — leaked-password protection is disabled in Supabase Auth. This is an Auth dashboard configuration setting and was not changed through SQL.
- Performance: two informational unused-index notices. No index was removed because the low usage may be due to the audit window and removing indexes without workload evidence could hurt queries.

## Official curriculum source availability

The department syllabus pages continue to be the authoritative index:
- Civil: https://jntuacep.ac.in/departments/dept-of-civil/syllabus.php
- EEE: https://jntuacep.ac.in/departments/dept-of-eee/syllabus.php
- ECE: https://jntuacep.ac.in/departments/dept-of-ece/syllabus.php
- Mechanical: https://jntuacep.ac.in/departments/dept-of-mech/Under_graduate_syllabus.php
- CSE: https://jntuacep.ac.in/departments/dept-of-cse/syllabus.php

During this pass, the official EEE R23 first-year PDF was readable, and the official ECE R20 course-structure PDF was identified in search indexing. Several other linked official PDFs returned inaccessible responses to automated retrieval. Search snippets or a generic R23 course structure with blank branch-specific subject cells are not sufficient evidence to safely populate the missing 47 groups.

No guessed curriculum rows were inserted. The correct next step is to obtain readable official branch-specific course-structure PDFs, stage all subject rows with source-page references, compare existing rows, then import only fully verified groups.

## Remaining end-to-end checks

1. Test Google OAuth sign-in, save, reload, restore, sign-out, and account switching in a real browser session.
2. Verify Results-page parsing against the current official results listing and check its fallback link on mobile.
3. Test installed PWA cache refresh and navigation on Android and desktop.
4. Obtain the remaining official branch-specific PDFs and complete the 47 empty catalogue groups without inferring missing course titles.
5. Enable leaked-password protection in Supabase Auth dashboard and re-run the security advisor.
