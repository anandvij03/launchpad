/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as academia from "../academia.js";
import type * as ai from "../ai.js";
import type * as aiClient from "../aiClient.js";
import type * as aiSettings from "../aiSettings.js";
import type * as aiValidation from "../aiValidation.js";
import type * as applications from "../applications.js";
import type * as authHelpers from "../authHelpers.js";
import type * as cohort from "../cohort.js";
import type * as communities from "../communities.js";
import type * as communityCanonical from "../communityCanonical.js";
import type * as contactFields from "../contactFields.js";
import type * as crons from "../crons.js";
import type * as data_import from "../data_import.js";
import type * as deadline_events from "../deadline_events.js";
import type * as discover from "../discover.js";
import type * as discoverSync from "../discoverSync.js";
import type * as documentHelpers from "../documentHelpers.js";
import type * as documents from "../documents.js";
import type * as extension from "../extension.js";
import type * as gradApplications from "../gradApplications.js";
import type * as http from "../http.js";
import type * as ingestion from "../ingestion.js";
import type * as migrations from "../migrations.js";
import type * as notes from "../notes.js";
import type * as opportunities from "../opportunities.js";
import type * as organizations from "../organizations.js";
import type * as persons from "../persons.js";
import type * as piiScrub from "../piiScrub.js";
import type * as programs from "../programs.js";
import type * as recommenderPortal from "../recommenderPortal.js";
import type * as scholarships from "../scholarships.js";
import type * as seed from "../seed.js";
import type * as sopDrafts from "../sopDrafts.js";
import type * as systemMap from "../systemMap.js";
import type * as testPreps from "../testPreps.js";
import type * as tokenHelpers from "../tokenHelpers.js";
import type * as userProfile from "../userProfile.js";
import type * as workspaces from "../workspaces.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  academia: typeof academia;
  ai: typeof ai;
  aiClient: typeof aiClient;
  aiSettings: typeof aiSettings;
  aiValidation: typeof aiValidation;
  applications: typeof applications;
  authHelpers: typeof authHelpers;
  cohort: typeof cohort;
  communities: typeof communities;
  communityCanonical: typeof communityCanonical;
  contactFields: typeof contactFields;
  crons: typeof crons;
  data_import: typeof data_import;
  deadline_events: typeof deadline_events;
  discover: typeof discover;
  discoverSync: typeof discoverSync;
  documentHelpers: typeof documentHelpers;
  documents: typeof documents;
  extension: typeof extension;
  gradApplications: typeof gradApplications;
  http: typeof http;
  ingestion: typeof ingestion;
  migrations: typeof migrations;
  notes: typeof notes;
  opportunities: typeof opportunities;
  organizations: typeof organizations;
  persons: typeof persons;
  piiScrub: typeof piiScrub;
  programs: typeof programs;
  recommenderPortal: typeof recommenderPortal;
  scholarships: typeof scholarships;
  seed: typeof seed;
  sopDrafts: typeof sopDrafts;
  systemMap: typeof systemMap;
  testPreps: typeof testPreps;
  tokenHelpers: typeof tokenHelpers;
  userProfile: typeof userProfile;
  workspaces: typeof workspaces;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
