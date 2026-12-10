# JNTUA Student Hub — Audit 10 December 2026

## Scope

- College: JNTUACEP only
- Regulations: R20 and R23 only; R26 is intentionally excluded
- Branches: CE, EEE, ECE, ME, CSE
- Semesters: 1-1 through 4-2
- Expected catalogue groups: 2 regulations × 5 branches × 8 semesters = 80

## Live catalogue coverage

| Regulation | Active subject rows | Populated branch/semester groups | Missing groups |
|---|---:|---:|---:|
| R20 | 241 | 30 / 40 | 10 |
| R23 | 21 | 3 / 40 | 37 |
| Total | 262 | 33 / 80 | 47 |

### R20 missing groups

- CE: 3-1, 3-2, 4-1, 4-2
- EEE: 2-1, 2-2, 3-1, 3-2, 4-1, 4-2
- CSE, ECE and ME: all 8 semesters are populated.

### R23 missing groups

- CSE: 2-1, 2-2, 3-1, 3-2, 4-1
- CE, EEE, ECE and ME: all 8 semesters are missing.
- CSE currently has 1-1, 1-2 and 4-2.

## Structural checks run against the live database

- No active zero-credit or negative-credit subject rows were found.
- No duplicate active subject names were found within a regulation/branch/semester.
- Four populated 4-2 groups each contain exactly one Project Work row with 12 credits: R20 CSE, R20 ECE, R20 ME and R23 CSE.
- The active R20 electives are represented as fixed-credit elective slots; the option lists are not inserted as extra required subjects.
- R20 subject_type values preserve the source course-category codes (BS, ES, PC, PE, OE, etc.). Labs remain separate subject rows and are identified by their names in the catalogue UI.
- R23 CSE 1-1 (19.5 credits), 1-2 (20.5 credits) and 4-2 (12 credits) totals match the linked JNTUACEP course-structure PDF.
- R20 CSE 3-1 (21.5), 3-2 (21.5), 4-1 (23) and 4-2 (12) totals match the JNTUACEP R20 course-structure pages checked.
- R20 ECE 3-1 total (21.5 credits) matches the available JNTUACEP ECE R20 course-structure page.

## Official grading correction

Both JNTUA R20 and R23 use the following 10-point grading scale:

| Grade | Description | Grade points |
|---|---|---:|
| S | Superior | 10 |
| A | Excellent | 9 |
| B | Very Good | 8 |
| C | Good | 7 |
| D | Average | 6 |
| E | Pass / Pass Average | 5 |
| F | Fail | 0 |
| Ab | Absent | 0 |

A+ is not the official top-grade label in these JNTUA regulation tables. For compatibility with old drafts and OCR output, the app accepts A+ as an alias and normalizes it to S. MP is not in the official grading table; it remains a non-calculable withheld/malpractice status and is not treated as a zero-point grade.

## Why missing subject rows were not auto-filled

The official JNTUACEP department pages link the course-structure documents, but several PDF links could not be extracted reliably during this audit. The R23 CSE structure itself contains blank subject titles in multiple later-semester rows. Those blank entries cannot safely be converted into subject names or codes.

No missing branch/semester groups were populated from guesses or from a non-autonomous JNTUA curriculum in place of JNTUACEP's autonomous course structure. The 47 missing groups remain clearly missing until their exact official course-structure PDFs can be read and checked.

## Official sources

### Regulations and grading

- JNTUA B.Tech R20 Academic Regulations: https://dap.jntua.ac.in/wp-content/uploads/2022/07/JNTUA-B.Tech_.-R20-Academic-Regulations-Final.pdf
- JNTUA B.Tech R23 Regulations (revised 2025): https://dap.jntua.ac.in/wp-content/uploads/2025/06/JNTUA-UG-Programmes-B.Tech_.-R23-Regulations-25-6-2025.pdf

### JNTUACEP course-structure pages

- Civil: https://jntuacep.ac.in/departments/dept-of-civil/syllabus.php
- EEE: https://jntuacep.ac.in/departments/dept-of-eee/syllabus.php
- ECE: https://jntuacep.ac.in/departments/dept-of-ece/syllabus.php
- Mechanical: https://jntuacep.ac.in/departments/dept-of-mech/Under_graduate_syllabus.php
- CSE: https://jntuacep.ac.in/departments/dept-of-cse/syllabus.php

### Course structures checked

- JNTUACEP CSE R20: https://jntuacep.ac.in/departments/dept-of-cse/R20-CSE-%20Course%20Structure.pdf
- JNTUACEP CSE R23: https://jntuacep.ac.in/departments/dept-of-cse/R23%20Course%20Structure.pdf
- JNTUACEP ECE R20: https://jntuacep.ac.in/departments/dept-of-ece/ECE_R20_Full_Course_Structure_Syllabus.pdf

## Follow-up release gate

Do not mark the R20/R23 catalogue complete until all 80 branch/semester groups have been checked against the exact JNTUACEP official documents, including subject codes, names, credits, labs, elective slots and the single 4-2 Project Work row.
