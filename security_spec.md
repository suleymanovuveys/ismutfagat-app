# Qaim Zəki Security Specification

## Data Invariants
1. PII (`email`, saved video IDs) resides exclusively in `/usersPrivate/{userId}` and is readable/writable only by `userId`.
2. Public profiles in `/publicProfiles/{userId}` contain zero email, phone, or address fields.
3. Videos enforce strict duration bounds: `kind == 'long'` => `1 <= durationSec <= 7200`; `kind == 'short'` => `1 <= durationSec <= 300`.
4. Private conversations are strictly bounded to 2 unique participants (`participantIds.size() == 2`), and only those participants can read or query messages in `/conversations/{conversationId}/messages/{messageId}` (Master Gate via parent `get()`).
5. Notifications are strictly readable, updatable, and deletable by `recipientId`.
6. All creator/author/sender UID fields must equal `request.auth.uid` on creation and remain immutable on update.
7. All `createdAt` / `updatedAt` timestamps must equal `request.time`.

## Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated profile write**: `POST /publicProfiles/u1` with no auth.
2. **Email spoofing / unverified write**: `POST /videos/v1` with `email_verified: false`.
3. **PII cross-user read**: `GET /usersPrivate/victim` as `attacker`.
4. **Shadow field injection**: `POST /publicProfiles/attacker` including `isVerified: true`.
5. **Author impersonation**: `POST /videos/v2` with `authorId: 'victim'`.
6. **Long video duration overflow**: `POST /videos/v3` with `kind: 'long', durationSec: 9999`.
7. **Short video duration overflow**: `POST /videos/v4` with `kind: 'short', durationSec: 600`.
8. **ID poisoning**: `POST /channels/<150-char string with spaces>` with invalid document ID.
9. **Counter tampering**: `PATCH /channels/c1` setting `subscribersCount: 999999`.
10. **Non-participant chat read**: `GET /conversations/c_ab/messages/m1` as `user_c`.
11. **Voice message waveform bloat**: `POST /conversations/c_ab/messages/m2` with `waveform` array of length `200`.
12. **Notification cross-user hijack**: `GET /notifications/n_victim` as `attacker` or `PATCH` modifying `summary`.
