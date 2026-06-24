# LAUNCHPAD — Data Model

All entities below are Convex tables. Fields marked **(shared)** are used by both tracks.

## Person (shared)

The unified contact graph. A professor met during thesis outreach today may be a PhD advisor target in 18 months — same record, evolving role.

| Field | Type | Notes |
|---|---|---|
| name | string | |
| role | enum | `recruiter` \| `professor_pi` \| `alumnus` \| `hr_contact` \| `recommender` \| `other` |
| organization_id | ref → Organization | |
| email | string | |
| linkedin_url | string? | |
| relationship_type | enum | `cold` \| `warm_intro` \| `met_in_person` \| `existing_mentor` |
| research_areas | string[]? | for PIs — used by advisor fit scoring |
| notes | text | free-form |
| last_contacted_at | date? | |
| follow_up_at | date? | drives reminder engine |
| linked_opportunity_ids | ref[]? | |
| linked_program_ids | ref[]? | |

## Organization (shared)

| Field | Type | Notes |
|---|---|---|
| name | string | |
| type | enum | `company` \| `university` \| `research_lab` \| `government` |
| location | string | city, country |
| website | string | |

## Opportunity (Industry track)

| Field | Type | Notes |
|---|---|---|
| title | string | |
| organization_id | ref → Organization | |
| type | enum | `internship` \| `job` \| `capstone` \| `undergrad_thesis` |
| source | enum | `career_page` \| `linkedin` \| `professor_outreach` \| `iaeste_daad_program` \| `cold_email` \| `manual_other` |
| posted_date | date? | |
| application_deadline | date? | nullable — rolling admissions exist |
| jd_text | text | pasted or vision-API extracted |
| status | enum | see Application pipeline states (doc 03) |
| fit_score | number 0–100 | computed, see doc 02 |
| primary_contact_id | ref → Person? | |
| application_id | ref → Application? | |
| ingestion_method | enum | `manual_paste` \| `screenshot_vision_api` \| `pdf_vision_api` \| `scraped` |

## Application (Industry track)

| Field | Type | Notes |
|---|---|---|
| opportunity_id | ref → Opportunity | |
| status | enum | pipeline state, see doc 03 |
| document_ids | ref[] → Document | CV/cover letter versions used |
| submitted_at | date? | |
| response_at | date? | |
| interview_dates | date[]? | |
| outcome | enum? | `offer` \| `rejected` \| `withdrawn` \| `ghosted` |
| outreach_log | OutreachEntry[] | see below |

### OutreachEntry (embedded)

| Field | Type |
|---|---|
| date | date |
| channel | enum: `email` \| `linkedin` \| `in_person` \| `referral` |
| summary | text |
| follow_up_due | date? |

## Program (Academia track)

| Field | Type | Notes |
|---|---|---|
| university | string | |
| department | string | |
| degree_type | enum | `MS` \| `PhD` |
| organization_id | ref → Organization | |
| ranking_note | string? | freeform, e.g. QS rank or domain reputation |
| funding_type | enum | `funded_assistantship` \| `self_funded` \| `mixed_unclear` |
| application_deadline | date | |
| website | string | |
| tier | enum | `reach` \| `match` \| `safety` |
| fit_score | number 0–100 | computed, see doc 04 |
| advisor_ids | ref[] → Person | candidate advisors at this program |
| decision_log | DecisionLogEntry[] | why added/dropped, see doc 04 |
| status | enum | shortlist pipeline state, see doc 04 |

## GradApplication (Academia track)

| Field | Type | Notes |
|---|---|---|
| program_id | ref → Program | |
| status | enum | see doc 05 pipeline |
| required_docs_checklist | ChecklistItem[] | auto-populated from Program |
| sop_document_id | ref → Document? | |
| lor_status | LORStatus[3] | one per recommender |
| test_scores_required | enum[] | `GRE` \| `TOEFL` \| `IELTS` \| `none` |
| submitted_at | date? | |
| decision_at | date? | |
| outcome | enum? | `admit_funded` \| `admit_unfunded` \| `waitlist` \| `reject` |
| funding_offer_notes | text? | |

### LORStatus (embedded)

| Field | Type |
|---|---|
| recommender_id | ref → Person |
| status | enum: `not_requested` \| `requested` \| `in_progress` \| `submitted` |
| reminder_at | date? |

## Document (shared)

| Field | Type | Notes |
|---|---|---|
| type | enum | `cv` \| `cover_letter` \| `sop` \| `transcript` \| `test_score_report` \| `other` |
| target_type | enum | `opportunity` \| `program` \| `master_template` |
| target_id | ref? | null if master template |
| version | number | |
| file_url | string | |
| diff_summary | text? | what changed from the master template, for SOP reuse |
| created_at | date | |

## DeadlineEvent (shared)

| Field | Type | Notes |
|---|---|---|
| linked_entity_type | enum | `opportunity` \| `application` \| `grad_application` \| `test_prep` \| `lor` |
| linked_entity_id | ref | |
| date | date | |
| label | string | |
| urgency_score | number | computed, see doc 06 |
| track | enum | `industry` \| `academia` — drives calendar color |

## TestPrep (Academia track)

| Field | Type | Notes |
|---|---|---|
| test_type | enum | `GRE` \| `TOEFL` \| `IELTS` |
| target_date | date | |
| score_target | string | |
| practice_log | PracticeEntry[] | |

### PracticeEntry (embedded)

| Field | Type |
|---|---|
| date | date |
| practice_score | string |
| notes | text? |

## Entity Relationship Summary

```
Organization 1──* Person
Organization 1──* Opportunity
Organization 1──* Program

Opportunity 1──1 Application ──* OutreachEntry
Opportunity *──1 Person (primary_contact)

Program *──* Person (advisors)
Program 1──1 GradApplication
GradApplication *──3 LORStatus ──1 Person (recommender)

Document *──1 (Opportunity | Program | none)
DeadlineEvent *──1 (Opportunity | Application | GradApplication | TestPrep | LORStatus)
```
