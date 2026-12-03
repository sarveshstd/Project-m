-- =============================================================================
-- M-ShareAuto — Complete Production Schema + Initial Admin & Frontend Users Seed
-- Import this single file in cPanel -> phpMyAdmin -> Import tab
-- =============================================================================

SET NAMES utf8mb4;
SET time_zone = '+05:30';

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role ENUM('admin', 'resident') NOT NULL DEFAULT 'resident',
  username VARCHAR(64) NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  phone_normalized VARCHAR(20) NOT NULL UNIQUE,
  phone_masked VARCHAR(24) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  community_name VARCHAR(150) NOT NULL,
  tower VARCHAR(60) NOT NULL DEFAULT '',
  floor_number VARCHAR(30) NOT NULL DEFAULT '',
  flat_number VARCHAR(40) NOT NULL DEFAULT '',
  join_comment VARCHAR(500) NULL,
  avatar_url MEDIUMTEXT NULL,
  invite_id BIGINT UNSIGNED NULL,
  status ENUM('pending', 'approved', 'rejected', 'removed') NOT NULL DEFAULT 'pending',
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  is_suspect TINYINT(1) NOT NULL DEFAULT 0,
  suspect_score INT UNSIGNED NOT NULL DEFAULT 0,
  suspect_reason VARCHAR(255) NULL,
  suspect_flagged_at DATETIME NULL,
  removed_by BIGINT UNSIGNED NULL,
  removed_at DATETIME NULL,
  removed_reason VARCHAR(255) NULL,
  total_bookings INT UNSIGNED NOT NULL DEFAULT 0,
  total_cancellations INT UNSIGNED NOT NULL DEFAULT 0,
  total_calls_made INT UNSIGNED NOT NULL DEFAULT 0,
  total_reports INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_community_status (community_name, status),
  INDEX idx_users_suspect (is_suspect, status),
  CONSTRAINT fk_users_approved_by FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_users_removed_by FOREIGN KEY (removed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invites (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invite_token VARCHAR(64) NOT NULL UNIQUE,
  community_name VARCHAR(150) NOT NULL,
  label VARCHAR(120) NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  max_uses INT UNSIGNED NULL,
  uses_count INT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_invites_active (is_active, expires_at),
  CONSTRAINT fk_invites_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  session_token_hash CHAR(64) NOT NULL UNIQUE,
  csrf_token CHAR(64) NOT NULL,
  ip_address VARCHAR(45) NOT NULL,
  user_agent VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sessions_user (user_id),
  INDEX idx_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rides (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  creator_user_id BIGINT UNSIGNED NOT NULL,
  community_name VARCHAR(150) NOT NULL,
  pickup_point VARCHAR(140) NOT NULL,
  drop_point VARCHAR(140) NOT NULL,
  ride_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  seats_total TINYINT UNSIGNED NOT NULL,
  seats_taken TINYINT UNSIGNED NOT NULL DEFAULT 0,
  visibility_mode ENUM('public', 'private') NOT NULL DEFAULT 'public',
  note VARCHAR(280) NULL,
  status ENUM('open', 'full', 'cancelled', 'completed') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_rides_feed (community_name, ride_date, status, created_at),
  INDEX idx_rides_creator_date (creator_user_id, ride_date),
  CONSTRAINT fk_rides_creator FOREIGN KEY (creator_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ride_bookings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ride_id BIGINT UNSIGNED NOT NULL,
  passenger_user_id BIGINT UNSIGNED NOT NULL,
  seats_booked TINYINT UNSIGNED NOT NULL DEFAULT 1,
  status ENUM('booked', 'cancelled') NOT NULL DEFAULT 'booked',
  call_count INT UNSIGNED NOT NULL DEFAULT 0,
  first_called_at DATETIME NULL,
  last_called_at DATETIME NULL,
  booked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cancelled_at DATETIME NULL,
  INDEX idx_bookings_ride_status (ride_id, status),
  INDEX idx_bookings_passenger_status (passenger_user_id, status),
  CONSTRAINT fk_bookings_ride FOREIGN KEY (ride_id) REFERENCES rides(id) ON DELETE CASCADE,
  CONSTRAINT fk_bookings_passenger FOREIGN KEY (passenger_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS call_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id BIGINT UNSIGNED NOT NULL,
  ride_id BIGINT UNSIGNED NOT NULL,
  caller_user_id BIGINT UNSIGNED NOT NULL,
  receiver_user_id BIGINT UNSIGNED NOT NULL,
  ip_address VARCHAR(45) NOT NULL,
  user_agent VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_calls_ride (ride_id, created_at),
  INDEX idx_calls_caller (caller_user_id, created_at),
  CONSTRAINT fk_calls_booking FOREIGN KEY (booking_id) REFERENCES ride_bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_calls_ride FOREIGN KEY (ride_id) REFERENCES rides(id) ON DELETE CASCADE,
  CONSTRAINT fk_calls_caller FOREIGN KEY (caller_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_calls_receiver FOREIGN KEY (receiver_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS suspect_flags (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  ride_id BIGINT UNSIGNED NULL,
  booking_id BIGINT UNSIGNED NULL,
  flag_type ENUM('BOOK_CALL_CANCEL', 'REPEATED_CANCEL', 'EXCESSIVE_CALLS', 'USER_REPORTED', 'ADMIN_MANUAL') NOT NULL DEFAULT 'BOOK_CALL_CANCEL',
  severity ENUM('high', 'medium') NOT NULL DEFAULT 'high',
  details VARCHAR(500) NOT NULL,
  status ENUM('open', 'dismissed', 'actioned_removed') NOT NULL DEFAULT 'open',
  resolved_by BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_suspect_flags_status (status, created_at),
  INDEX idx_suspect_flags_user (user_id, status),
  CONSTRAINT fk_suspect_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_suspect_ride FOREIGN KEY (ride_id) REFERENCES rides(id) ON DELETE SET NULL,
  CONSTRAINT fk_suspect_booking FOREIGN KEY (booking_id) REFERENCES ride_bookings(id) ON DELETE SET NULL,
  CONSTRAINT fk_suspect_resolver FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_reports (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reporter_user_id BIGINT UNSIGNED NOT NULL,
  reported_user_id BIGINT UNSIGNED NOT NULL,
  ride_id BIGINT UNSIGNED NULL,
  reason VARCHAR(80) NOT NULL,
  details VARCHAR(400) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_reports_reported (reported_user_id, created_at),
  INDEX idx_reports_reporter (reporter_user_id, created_at),
  CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_reports_reported FOREIGN KEY (reported_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_reports_ride FOREIGN KEY (ride_id) REFERENCES rides(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_user_id BIGINT UNSIGNED NULL,
  target_user_id BIGINT UNSIGNED NULL,
  ride_id BIGINT UNSIGNED NULL,
  action_type VARCHAR(60) NOT NULL,
  description VARCHAR(500) NOT NULL,
  metadata_json TEXT NULL,
  ip_address VARCHAR(45) NOT NULL,
  user_agent VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_activity_created (created_at),
  INDEX idx_activity_action (action_type, created_at),
  INDEX idx_activity_actor (actor_user_id, created_at),
  CONSTRAINT fk_activity_actor FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_activity_target FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_activity_ride FOREIGN KEY (ride_id) REFERENCES rides(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
  rate_key VARCHAR(128) NOT NULL PRIMARY KEY,
  attempts INT UNSIGNED NOT NULL DEFAULT 1,
  window_started_at DATETIME NOT NULL,
  blocked_until DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ride_templates (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  community_name VARCHAR(150) NOT NULL,
  title VARCHAR(120) NOT NULL,
  pickup_point VARCHAR(140) NOT NULL,
  drop_point VARCHAR(140) NOT NULL,
  default_note VARCHAR(280) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_templates_community (community_name, is_active, sort_order),
  CONSTRAINT fk_templates_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Clear any login rate limits from previous failed attempts
DELETE FROM rate_limits;

-- =============================================================================
-- 1. ADMIN ACCOUNT
--    Replace the password_hash placeholder with a bcrypt hash before importing.
-- =============================================================================
INSERT INTO users (
  id, role, username, full_name, phone_normalized, phone_masked, password_hash,
  community_name, tower, floor_number, flat_number, join_comment, status, approved_at
) VALUES (
  1, 'admin', 'admin', 'Society Admin (Managing Committee)', '9000000001', '+91 ••••••••01',
  'REPLACE_WITH_BCRYPT_HASH',
  'Sahyadri Greens Co-op Housing Society', 'Admin Office', 'G', 'MC-01',
  'Official Sahyadri Greens M-ShareAuto Portal Administrator', 'approved', NOW()
)
ON DUPLICATE KEY UPDATE
  role = 'admin',
  username = 'admin',
  phone_normalized = '9000000001',
  password_hash = 'REPLACE_WITH_BCRYPT_HASH',
  status = 'approved';

-- =============================================================================
-- 3. FRONTEND RESIDENT USERS
--    Replace each password_hash placeholder with a bcrypt hash before importing.
--    - Rohan Deshmukh : 9820111221 (Approved)
--    - Priya Kulkarni : 9820333443 (Approved)
--    - Amit Joshi     : 9820555665 (Approved)
--    - Sneha Patil    : 9820777887 (Approved)
--    - Vikram Sawant  : 9820999009 (Approved)
-- =============================================================================
INSERT INTO users (
  id, role, username, full_name, phone_normalized, phone_masked, password_hash,
  community_name, tower, floor_number, flat_number, join_comment, invite_id,
  status, approved_by, approved_at
) VALUES
(
  2, 'resident', NULL, 'Rohan Deshmukh', '9820111221', '+91 ••••••••21',
  'REPLACE_WITH_BCRYPT_HASH',
  'Sahyadri Greens Co-op Housing Society', 'Tower A', '4', '402',
  'Owner since 2022', NULL, 'approved', 1, NOW()
),
(
  3, 'resident', NULL, 'Priya Kulkarni', '9820333443', '+91 ••••••••43',
  'REPLACE_WITH_BCRYPT_HASH',
  'Sahyadri Greens Co-op Housing Society', 'Tower B', '7', '704',
  'Daily commuter to Metro & IT Park', NULL, 'approved', 2, NOW()
),
(
  4, 'resident', NULL, 'Amit Joshi', '9820555665', '+91 ••••••••65',
  'REPLACE_WITH_BCRYPT_HASH',
  'Sahyadri Greens Co-op Housing Society', 'Tower C', '2', '201',
  'Working at BKC / Station route', NULL, 'approved', 1, NOW()
),
(
  5, 'resident', NULL, 'Sneha Patil', '9820777887', '+91 ••••••••87',
  'REPLACE_WITH_BCRYPT_HASH',
  'Sahyadri Greens Co-op Housing Society', 'Tower B', '7', '702',
  'Shifted to B-702 last week, next door to Kulkarni family', NULL, 'approved', 2, NOW()
),
(
  6, 'resident', NULL, 'Vikram Sawant', '9820999009', '+91 ••••••••09',
  'REPLACE_WITH_BCRYPT_HASH',
  'Sahyadri Greens Co-op Housing Society', 'Tower D', '1', '104',
  'Tenant in D-104', NULL, 'approved', 1, NOW()
)
ON DUPLICATE KEY UPDATE
  password_hash = VALUES(password_hash),
  status = 'approved';

-- =============================================================================
-- 4. SAMPLE TODAY RIDES (Available Rides & Full Ride)
-- =============================================================================
INSERT IGNORE INTO rides (
  id, creator_user_id, community_name, pickup_point, drop_point,
  ride_date, start_time, end_time, seats_total, seats_taken, visibility_mode, note, status
) VALUES
(
  1, 4, 'Sahyadri Greens Co-op Housing Society',
  'Main Gate Auto Stand', 'Thane / Local Railway Station',
  CURDATE(), '23:10:00', '23:30:00', 1, 1, 'public',
  'Auto booked at Gate 1, splitting meter fare equally.', 'full'
),
(
  2, 3, 'Sahyadri Greens Co-op Housing Society',
  'Clubhouse Gate 2', 'Metro Line Station (East)',
  CURDATE(), '23:20:00', '23:45:00', 2, 0, 'public',
  'Leaving sharp on time from Gate 2 security cabin.', 'open'
),
(
  3, 2, 'Sahyadri Greens Co-op Housing Society',
  'Main Gate 1 (Kaali-Peeli Naka)', 'Mindspace / IT Park Circle',
  CURDATE(), '23:30:00', '23:55:00', 2, 0, 'public',
  'Share auto waiting near Gate 1 security boom barrier. Meter fare split equally 3 ways; taking the Eastern Express Highway flyover route to avoid junction traffic.', 'open'
);

INSERT IGNORE INTO ride_bookings (
  id, ride_id, passenger_user_id, seats_booked, status, call_count, booked_at
) VALUES (
  1, 1, 2, 1, 'booked', 0, NOW()
);

-- =============================================================================
-- 5. DEFAULT ADMIN ROUTE TEMPLATES FOR 1-TAP RIDE CREATION
-- =============================================================================
INSERT IGNORE INTO ride_templates (
  id, community_name, title, pickup_point, drop_point, default_note, is_active, sort_order, created_by
) VALUES
(
  1, 'Sahyadri Greens Co-op Housing Society',
  'Main Gate 1 → Railway Station',
  'Main Gate 1 Auto Stand', 'Local Railway Station',
  NULL, 1, 1, 1
),
(
  2, 'Sahyadri Greens Co-op Housing Society',
  'Clubhouse Gate 2 → Metro Station',
  'Clubhouse Gate 2', 'Metro Line Station (East)',
  NULL, 1, 2, 1
),
(
  3, 'Sahyadri Greens Co-op Housing Society',
  'Main Gate 1 → Mindspace IT Park',
  'Main Gate 1 (Kaali-Peeli Naka)', 'Mindspace / IT Park Circle',
  NULL, 1, 3, 1
);


