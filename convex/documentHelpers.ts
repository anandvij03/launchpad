import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

export type DocumentTargetType = "opportunity" | "program" | "master_template";

/**
 * Validates that a document attachment destination belongs to `workspaceId`
 * and points to a real record in the expected table.
 */
export async function validateDocumentDestination(
  ctx: QueryCtx | MutationCtx,
  workspaceId: Id<"workspaces">,
  targetType: DocumentTargetType,
  targetId?: string
): Promise<string | undefined> {
  const trimmedTargetId = targetId?.trim();

  if (targetType === "master_template") {
    if (trimmedTargetId) {
      throw new Error("Master template documents cannot specify a target_id.");
    }
    return undefined;
  }

  if (!trimmedTargetId) {
    throw new Error(`A valid ${targetType} target_id is required.`);
  }

  const expectedTable = targetType === "program" ? "programs" : "opportunities";
  const dbWithNormalize = ctx.db as typeof ctx.db & {
    normalizeId?: (tableName: "programs" | "opportunities", id: string) => Id<"programs"> | Id<"opportunities"> | null;
  };

  let resolvedId: Id<"programs"> | Id<"opportunities"> | null = null;
  if (typeof dbWithNormalize.normalizeId === "function") {
    resolvedId = dbWithNormalize.normalizeId(expectedTable, trimmedTargetId);
    if (!resolvedId) {
      throw new Error(`Target ${targetType} was not found.`);
    }
  }

  const targetRecord = await ctx.db.get((resolvedId ?? trimmedTargetId) as Id<"programs"> | Id<"opportunities">);
  if (!targetRecord || targetRecord.workspace_id !== workspaceId) {
    throw new Error(`Access denied: target ${targetType} does not belong to this workspace.`);
  }

  if (targetType === "program" && !("university" in targetRecord)) {
    throw new Error("Target record is not a program.");
  }
  if (targetType === "opportunity" && !("organization_id" in targetRecord)) {
    throw new Error("Target record is not an opportunity.");
  }

  return trimmedTargetId;
}

/**
 * Verifies that `storageId` was uploaded via a server-issued upload ticket for `workspaceId`
 * (or is already attached to a document owned by `workspaceId`).
 */
export async function requireWorkspaceStorageUpload(
  ctx: QueryCtx | MutationCtx,
  workspaceId: Id<"workspaces">,
  storageId: Id<"_storage">,
  options: { allowExistingDocument?: boolean } = {}
): Promise<{ uploadId?: Id<"storage_uploads">; workspaceId: Id<"workspaces"> }> {
  const uploadGrant = await ctx.db
    .query("storage_uploads")
    .withIndex("by_storage_id", (q) => q.eq("storage_id", storageId))
    .first();

  if (uploadGrant) {
    if (uploadGrant.workspace_id !== workspaceId) {
      throw new Error("Access denied: storage blob belongs to a different workspace.");
    }
    return { uploadId: uploadGrant._id, workspaceId };
  }

  if (options.allowExistingDocument) {
    const docsWithBlob = await ctx.db
      .query("documents")
      .withIndex("by_storage_id", (q) => q.eq("storage_id", storageId))
      .collect();
    if (docsWithBlob.some((doc) => doc.workspace_id === workspaceId)) {
      return { workspaceId };
    }
  }

  throw new Error("Access denied: storage blob upload grant not found for this workspace.");
}

export async function markStorageUploadAttached(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  storageId: Id<"_storage">
): Promise<void> {
  const uploadGrant = await ctx.db
    .query("storage_uploads")
    .withIndex("by_storage_id", (q) => q.eq("storage_id", storageId))
    .first();

  if (!uploadGrant || uploadGrant.workspace_id !== workspaceId) {
    throw new Error("Access denied: storage blob upload grant not found for this workspace.");
  }

  if (!uploadGrant.attached_at) {
    await ctx.db.patch(uploadGrant._id, { attached_at: Date.now() });
  }
}

/**
 * Deletes only `documents` owned by `workspaceId`, revokes associated recommender shares,
 * and deletes storage blobs only when no `documents` row in ANY workspace still references them.
 */
export async function deleteDocumentsAndUnreferencedBlobs(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    documents: Array<Doc<"documents">>;
  }
): Promise<{ deletedCount: number; deletedStorageIds: Array<Id<"_storage">> }> {
  const candidateStorageIds = new Set<Id<"_storage">>();
  let deletedCount = 0;

  for (const doc of args.documents) {
    if (doc.workspace_id !== args.workspaceId) {
      continue;
    }

    const shareGrants = await ctx.db
      .query("recommender_document_shares")
      .withIndex("by_document", (q) => q.eq("document_id", doc._id))
      .collect();
    for (const share of shareGrants) {
      await ctx.db.delete(share._id);
    }

    if (doc.storage_id) {
      candidateStorageIds.add(doc.storage_id);
    }
    await ctx.db.delete(doc._id);
    deletedCount += 1;
  }

  const deletedStorageIds: Array<Id<"_storage">> = [];
  for (const storageId of candidateStorageIds) {
    const stillReferencedGlobally = await ctx.db
      .query("documents")
      .withIndex("by_storage_id", (q) => q.eq("storage_id", storageId))
      .first();

    if (!stillReferencedGlobally) {
      const grants = await ctx.db
        .query("storage_uploads")
        .withIndex("by_storage_id", (q) => q.eq("storage_id", storageId))
        .collect();
      for (const grant of grants) {
        if (grant.workspace_id === args.workspaceId) {
          await ctx.db.delete(grant._id);
        }
      }
      await ctx.storage.delete(storageId);
      deletedStorageIds.push(storageId);
    }
  }

  return { deletedCount, deletedStorageIds };
}
