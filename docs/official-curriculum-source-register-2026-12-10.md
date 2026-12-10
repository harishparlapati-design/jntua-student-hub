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
