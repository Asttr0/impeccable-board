# Security policy

## Reporting a vulnerability

Please do not open a public issue for an undisclosed vulnerability. Use GitHub's private vulnerability reporting for this repository. Include affected versions, reproduction steps, impact, and any suggested mitigation.

## Security model

Impeccable Board encrypts room content in the browser. The server receives ciphertext, opaque room identifiers, role-capability hashes, sequence numbers, message sizes, expiry, and operational timestamps. For attachments, it additionally receives the declared MIME type and ciphertext byte count; file names remain inside encrypted room events, and the server never generates plaintext thumbnails.

The model protects content from a curious host, database disclosure, and passive infrastructure compromise. It does not hide IP addresses, access timing, room size, or payload sizes. Anyone who obtains a capability link can use its role and decrypt content. A collaborator who can legitimately decrypt a room can copy its content. Lost encryption keys cannot be recovered.

Private-input ideas remain on their author's device until explicitly revealed. In the initial release, voting is hidden by the official client but is not cryptographically secret from a deliberately modified participant client.

Attachment envelopes use AES-GCM with a fresh 96-bit nonce. The room ID, attachment ID, MIME type, protocol label, and version are authenticated as additional data, preventing a host from silently replaying an attachment into another room or substituting its declared type. The first envelope byte is a public format version; length and MIME metadata are not hidden. An editor can consume a room's configured attachment quota, so deployments should keep the byte, count, and rate limits appropriate for their users. Orphaned ciphertext from a client that disconnects between upload and encrypted-manifest publication remains unreadable and is removed with room expiry or deletion.
