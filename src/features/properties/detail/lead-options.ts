/*
 * The lead form's options and target types, without the form itself. Cards and dialogs import
 * these, so the form's validation code (zod, react-hook-form) loads only when a form is shown
 * (performance audit PERF-25). lead-form.tsx re-exports them.
 */

export type LeadMode = "contact" | "offer" | "visit";

/** v1 agent-card intents. The visit intent is sent as a visit request. */
export const PROPERTY_INTENTS = [
  "Request the price for this property",
  "I'm interested",
  "Please contact me",
  "I want to visit the property",
  "I want to make an offer",
] as const;

export const PROJECT_INTENTS = ["Request the price list", "I'm interested", "Please contact me", "I want to visit the site"] as const;

export const VISIT_SLOTS = ["Morning (10 AM – 1 PM)", "Afternoon (1 PM – 4 PM)", "Evening (4 PM – 7 PM)"] as const;

/** A real listing: its enquiries go to its broker through the backend, as on rezide.in. */
export type LeadListing = { id: string; firmId: string; brokerId: string; name: string; path: string };

/** A real project: its enquiries go to the Rezide team, as on rezide.in. */
export type LeadProject = { developerName: string; projectName: string; location: string; budgetMin?: number; budgetMax?: number };
