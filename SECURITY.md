# Security policy

## Reporting a vulnerability

Please do not open a public issue for an undisclosed vulnerability. Use GitHub's private vulnerability reporting for this repository. Include affected versions, reproduction steps, impact, and any suggested mitigation.

## Security model

Impeccable Board encrypts room content in the browser. The server receives ciphertext, opaque room identifiers, role-capability hashes, sequence numbers, message sizes, expiry, and operational timestamps.

The model protects content from a curious host, database disclosure, and passive infrastructure compromise. It does not hide IP addresses, access timing, room size, or payload sizes. Anyone who obtains a capability link can use its role and decrypt content. A collaborator who can legitimately decrypt a room can copy its content. Lost encryption keys cannot be recovered.

Private-input ideas remain on their author's device until explicitly revealed. In the initial release, voting is hidden by the official client but is not cryptographically secret from a deliberately modified participant client.
