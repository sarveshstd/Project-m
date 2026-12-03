-- Run this AFTER importing database/schema.sql in GoDaddy phpMyAdmin
-- Creates initial Society Admin account:
-- Replace the password_hash placeholder with a bcrypt hash before running.

INSERT INTO users (
  role, username, full_name, phone_normalized, phone_masked, password_hash,
  community_name, tower, floor_number, flat_number, join_comment, status, approved_at
) VALUES (
  'admin',
  'admin',
  'Society Admin',
  '9000000001',
  '+91 ••••••••01',
  'REPLACE_WITH_BCRYPT_HASH',
  'Your Gated Community Name',
  'Admin Office',
  'G',
  'MC-01',
  'Initial Portal Administrator',
  'approved',
  NOW()
);

