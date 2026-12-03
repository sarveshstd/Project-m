-- Maharashtra Share Auto — Gated Community Portal Schema
-- Compatible with MySQL 5.7+ / 8.0+ and MariaDB 10.4+ (XAMPP & GoDaddy cPanel Shared Hosting)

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
  flag_type ENUM('BOOK_CALL_CANCEL', 'REPEATED_CANCEL', 'EXCESSIVE_CALLS', 'USER_REPORTED') NOT NULL,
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


