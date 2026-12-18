import type { Doc } from "./_generated/dataModel";

export function contactFields(person: Doc<"persons">) {
  return {
    _id: person._id,
    _creationTime: person._creationTime,
    workspace_id: person.workspace_id,
    name: person.name,
    role: person.role,
    organization_id: person.organization_id,
    email: person.email,
    linkedin_url: person.linkedin_url,
    relationship_type: person.relationship_type,
    research_areas: person.research_areas,
    notes: person.notes,
    last_contacted_at: person.last_contacted_at,
    follow_up_at: person.follow_up_at,
    linked_opportunity_ids: person.linked_opportunity_ids,
    linked_program_ids: person.linked_program_ids,
    fit_score: person.fit_score,
    fit_rationale: person.fit_rationale,
    profile_url: person.profile_url,
    is_starred: person.is_starred,
    recommender_packet_notes: person.recommender_packet_notes,
    portal_enabled: Boolean(person.portal_enabled && person.portal_digest && (person.portal_expires_at ?? 0) > Date.now()),
  };
}
