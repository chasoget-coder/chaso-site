# Chaso Firestore Security Specification

## Data Invariants
1. Public visitors can read `pouches`, `reviews`, and `siteConfig/media` so the comparison table and editorial hub load immediately without sign-in.
2. Only verified administrators (`isAdmin()`: bootstrapped owner `electro872@gmail.com` with `email_verified == true`, or UID present in `/admins/{uid}`) may create, update, or delete `pouches`, `reviews`, or `siteConfig`.
3. Every document write enforces exact required and allowed keys, strict field types, bounded string/array sizes, valid document IDs (`^[a-zA-Z0-9_-]+$`), server timestamps (`request.time`), and `updatedBy == request.auth.uid`.
4. `createdAt` is immutable after document creation.
5. `admins/{uid}` is never publicly readable or writable by non-admins, preventing self-assigned privilege escalation.
6. No PII (emails, phone numbers, home addresses) is stored in any public collection.

## Dirty Dozen Test Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated write to `/pouches/cafero-vanilla-latte`.
2. Non-admin signed-in user creates a pouch in `/pouches/fake-pouch`.
3. Spoofed email claim matching owner email with `email_verified: false`.
4. Admin create pouch with extra shadow field `{ ..., isVerified: true }`.
5. Admin create pouch with `brand` length > 80 characters.
6. Admin create pouch with `caffeineMg: -50` or `caffeineMg: 9999`.
7. Admin create pouch with `tastingNotes` array length > 5.
8. Admin create pouch with spoofed `updatedBy` UID != `request.auth.uid`.
9. Admin update pouch modifying immutable `createdAt`.
10. Admin create review with invalid `category: "Sponsored hype"` or invalid `slug: "bad slug!"`.
11. Non-admin attempts to self-assign `/admins/{uid}`.
12. Unauthenticated or non-admin write to `/siteConfig/media` or `test/connection`.
