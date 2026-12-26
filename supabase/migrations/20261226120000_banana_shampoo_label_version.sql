-- Adds the Banana shampoo bottle photographed on 2026-12-20 (formulation C240533/1)
-- as its own version. The seeded web version (C244837/1) is left unchanged.
-- Both reviewers signed on 2026-12-26: docs/product/research/review-packs/2026-12-26-basic-wash/returned/.
-- The source row supports the product NAME only. That page shows another
-- formulation code; the code and barcode here come from the label photos.
-- No directions, ingredients or verification events are added.
-- Applying this to a hosted database needs its own approval.
begin;
insert into public.product_versions (id, product_id, variant, market, barcode, formulation_ref, lifecycle) values ('40a9cc3e-0d0d-4a53-9a53-0c2f0c240533', '2bc26c97-9e88-552c-9bf0-173dc44e4636',
   'Hair Food Banana and Coconut for dry hair (label code C240533/1)', 'ZA', '3600542342933', 'C240533/1', 'active');
insert into public.product_claims (id, version_id, claim_key, statement) values ('7b1d5f0a-6a53-4c8e-9a1e-5f4c0c240533', '40a9cc3e-0d0d-4a53-9a53-0c2f0c240533', 'name',
   'Garnier Ultimate Blends Ultimate Blends Hair Food Nourishing Banana Hair Food Shampoo For Dry Hair');
insert into public.product_sources (id, version_id, source_url, archived_url, source_type, trust_tier, market, first_seen, last_checked) values ('5c9e2a71-3d4b-4f0a-8b6e-1a2f0c240533', '40a9cc3e-0d0d-4a53-9a53-0c2f0c240533', 'https://africa.garnier.com/en-za/about-our-brands/ultimate-blends-hub/ultimate-blends/hair-food/ultimate-blends-hair-food-banana-shampoo', null, 'manufacturer', 'T5', 'ZA', '2026-10-12', '2026-10-12');
commit;
