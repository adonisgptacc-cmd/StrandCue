# Draft: photographed Banana shampoo version

This SQL must not be applied to development, staging or production databases
yet. It does not constitute completion evidence.

The bottle photographed on 2026-12-20 carries formulation code F.I.L.
C240533/1. The catalogue holds the code shown on the manufacturer's web page
(C244837/1), so the bottle needs its own version.

Promote it only when all of these are true:

1. Both reviewers have confirmed the barcode, code and size against photos
   D20-02 to D20-04 (see the review pack in
   `docs/product/research/review-packs/2026-12-26-basic-wash/`).
2. A forward migration with a fresh timestamp carries this SQL, is added to the
   migration inventory, and is replayed through the migration tests.
3. Applying it to a hosted database has been approved separately.

Test: `tests/database/draft-banana-shampoo-version.test.ts`.
