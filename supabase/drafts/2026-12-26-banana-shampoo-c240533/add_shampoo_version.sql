-- DRAFT. Not part of the migration chain. Do not apply to any hosted database.
-- Adds the Banana shampoo bottle photographed on 2026-12-20 as its own version.
-- The seeded web version (formulation C244837/1) is left unchanged.
-- Directions, ingredients and verification events are deliberately absent:
-- they need human review first. See README.md.
begin;
insert into public.product_versions (id, product_id, variant, market, barcode, formulation_ref, lifecycle) values
  ('40a9cc3e-0d0d-4a53-9a53-0c2f0c240533', '2bc26c97-9e88-552c-9bf0-173dc44e4636',
   'Hair Food Banana and Coconut for dry hair (label code C240533/1)', 'ZA', '3600542342933', 'C240533/1', 'active');
insert into public.product_claims (id, version_id, claim_key, statement) values
  ('7b1d5f0a-6a53-4c8e-9a1e-5f4c0c240533', '40a9cc3e-0d0d-4a53-9a53-0c2f0c240533', 'name',
   'Garnier Ultimate Blends Ultimate Blends Hair Food Nourishing Banana Hair Food Shampoo For Dry Hair');
commit;
