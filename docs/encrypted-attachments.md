# Encrypted attachments

Impeccable Board supports reference images and files without giving the host readable content. Attachments use the same room key as encrypted events but a separate, versioned binary envelope and authenticated-data domain.

## Browser-to-server flow

1. The browser creates a random attachment UUID and reads the selected file into memory.
2. It encrypts the bytes with AES-256-GCM, a fresh 12-byte nonce, and authenticated data containing `attachment:v1`, the room ID, attachment ID, and MIME type.
3. It uploads `version byte || nonce || ciphertext || authentication tag` to the room-scoped attachment endpoint. The file name is never sent in the HTTP request.
4. After storage succeeds, the browser publishes the name, MIME type, plaintext size, ciphertext size, and reference ID inside the normal encrypted session state.
5. A room member downloads the opaque envelope and decrypts it locally. The server response is always `application/octet-stream`; the client applies the authenticated MIME type from encrypted room state.

There are no plaintext server thumbnails or preview derivatives. A failed manifest publication can leave an opaque orphan, but normal room deletion or expiry removes it.

## Storage and lifecycle

Ciphertext envelopes live in the same SQLite database as rooms and events. The attachment table references its room with `ON DELETE CASCADE`, so both explicit facilitator deletion and hourly expiry pruning remove associated blobs transactionally. Backups contain ciphertext plus observable metadata.

The host can observe room and attachment identifiers, declared MIME type, ciphertext size, creation time, source address at request time, and access timing. It cannot recover file names or contents without a room key.

## Quotas and abuse controls

The default single-container deployment requires no additional service. Operators can set:

- `ATTACHMENT_MAX_FILE_BYTES` (10 MiB)
- `ATTACHMENT_MAX_ROOM_BYTES` (100 MiB of ciphertext)
- `ATTACHMENT_MAX_FILES_PER_ROOM` (50)
- `ATTACHMENT_UPLOADS_PER_MINUTE` (20 per source address and room)

The server rejects oversized request bodies while streaming, checks room byte and count limits inside an immediate SQLite transaction, and limits upload attempts in memory. The client fetches the same quota values, shows remaining capacity, and explains file-size, room-space, count, and temporary rate failures.

## Export behavior

Attachments are **referenced**, never embedded:

- `decision.json` includes a top-level `attachments` manifest with `mode: "referenced"` and `includedInExport: false`.
- `.excalidraw` exports retain `files: {}` and include the same manifest under `impeccableBoard.attachmentExport`.
- Markdown lists attachment names and states that bytes are not embedded.
- PNG and SVG exports contain only what is already rendered on the canvas; attachment blobs are not silently inserted.

Opening an attachment after export still requires an unexpired room, an authorized capability, and the room encryption key.
