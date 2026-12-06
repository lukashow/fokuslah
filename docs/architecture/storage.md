# File Storage Architecture

> **Authority:** Storage of user files (P3 planning task documents, extracted text, data exports). Decision: [ADR 0014](../adr/0014-local-encrypted-file-storage.md).

## 1. Location

| Environment | Directory                                                             | Configuration                                                |
| ----------- | --------------------------------------------------------------------- | ------------------------------------------------------------ |
| Local dev   | `<repo root>/fokuslah-data/` (git-ignored)                            | `FILE_STORAGE_DIR=./fokuslah-data` (resolved from repo root) |
| Tests       | temporary dir per test run (`os.tmpdir()/fokuslah-test-<uuid>`)       | set by Vitest global setup                                   |
| Production  | Docker volume mounted at `/data/fokuslah-data` in the `api` container | `FILE_STORAGE_DIR=/data/fokuslah-data`                       |

Layout: `objects/<first 2 hex chars of uuid>/<uuid>.enc` (sharded to avoid huge directories). No original filenames, extensions, or user ids appear in paths.

## 2. Encryption Format

- Algorithm: AES-256-GCM via Node `crypto` (no extra dependency).
- Key: `FILE_ENCRYPTION_KEYS` = comma-separated `version:base64key` pairs (32-byte keys), `FILE_ENCRYPTION_ACTIVE_KEY_VERSION` selects the key for new writes. Old versions stay for reads (rotation).
- File layout: `magic "FKE1" (4 bytes) | keyVersion (1 byte) | iv (12 bytes) | ciphertext (…) | authTag (16 bytes)`.
- Additional authenticated data (AAD): the object UUID (prevents swapping files between records).
- Streaming encrypt/decrypt with `createCipheriv`/`createDecipheriv` and `pipeline`; writes go to `<uuid>.enc.tmp` then `rename` (atomic).

## 3. `StorageService` API

Implemented in `apps/api/src/infrastructure/storage/`; data exports use the same encrypted format.

```ts
put(input: { userId: string; purpose: StoredObjectPurpose; mimeType: string; stream: Readable }): Promise<StoredObject>
get(objectId: string, userId: string): Promise<{ meta: StoredObject; stream: Readable }>   // ownership enforced
delete(objectId: string, userId: string): Promise<void>                                     // soft delete row, then unlink file
purgeDeleted(): Promise<number>                                                             // maintenance job
```

- `put` computes SHA-256 of plaintext and size while streaming; enforces per-user quota (200 MB total across purposes).
- Only `StorageService` touches the filesystem; feature modules never use `fs` for user data.
- Downloads set `Content-Type` from metadata, `Content-Disposition: attachment` with the display name from the owning entity (sanitized), `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.

### P3 planner extraction

Content-sniff explicitly uploaded documents. Store the original assignment file and the resulting normalized `EXTRACTED_TEXT` as **separate owner-scoped encrypted objects**; the quota includes both. Reject mislabeled media. Rasterized PDF pages, decoded photo pixels and intermediate plaintext exist only in bounded memory for the extraction job. Release them on success, failure, timeout, cancellation or deletion; never create plaintext temp files, thumbnails, traces or support bundles. An uploaded assignment image is a document, not a camera/screen-monitoring frame.

Queue references only. Before reading the original or attaching extracted text, verify that the document, owning project root task and owner are still active; deletion racing extraction must not recreate an object or a link. Clean up any unattached output and follow the existing owner export/deletion and backup policy. Full extracted text stays out of database rows; only the existing bounded review evidence is retained there. The configured model gets text only. See [planner](../features/planner.md) and [ADR 0026 (proposed)](../adr/0026-server-document-ocr.md).

Timetable files are **not** planner documents. Neither preview nor commit archives the uploaded file in this store; only selected calendar entities and opaque import identities persist after commit.

## 4. Backups & Integrity

- Nightly backup archives the storage directory (already encrypted) together with the database dump (deployment.md). Encryption keys are backed up **separately** (password manager / secret store), never alongside data.
- A weekly maintenance job verifies that every non-deleted `stored_objects` row has a file and logs orphans (no auto-delete).

CR-0035 adds PROFILE_AVATAR to the existing encrypted owner-scoped store. The Web client passes only a bounded square pixel raster; the API generates the stored PNG without user-supplied metadata and removes replaced images.
