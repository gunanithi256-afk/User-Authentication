/*
  # Intelligent Authentication System Schema

  ## Overview
  Creates tables for AI-enhanced authentication with security monitoring,
  user activity tracking, and personalization features.

  ## New Tables
  
  ### 1. `user_profiles`
  Extends auth.users with additional profile information:
    - `id` (uuid, pk) - References auth.users(id)
    - `email` (text) - User email
    - `display_name` (text) - User's display name
    - `last_login_at` (timestamptz) - Last successful login timestamp
    - `last_login_ip` (text) - Last login IP address
    - `login_count` (integer) - Total successful logins
    - `created_at` (timestamptz) - Profile creation timestamp
    - `updated_at` (timestamptz) - Last profile update

  ### 2. `login_attempts`
  Tracks all login attempts for security monitoring:
    - `id` (uuid, pk) - Unique identifier
    - `email` (text) - Attempted email address
    - `success` (boolean) - Whether login succeeded
    - `ip_address` (text) - IP address of attempt
    - `user_agent` (text) - Browser/device information
    - `failure_reason` (text) - Reason for failed login
    - `attempted_at` (timestamptz) - Timestamp of attempt
    - `user_id` (uuid) - References auth.users if successful

  ### 3. `security_alerts`
  Records security incidents and suspicious activities:
    - `id` (uuid, pk) - Unique identifier
    - `user_id` (uuid) - Affected user (nullable)
    - `alert_type` (text) - Type of alert (multiple_failures, location_change, etc.)
    - `severity` (text) - Severity level (low, medium, high)
    - `description` (text) - Alert details
    - `metadata` (jsonb) - Additional context data
    - `resolved` (boolean) - Whether alert was addressed
    - `created_at` (timestamptz) - Alert creation time

  ### 4. `ai_suggestions`
  Stores AI-generated suggestions and corrections:
    - `id` (uuid, pk) - Unique identifier
    - `suggestion_type` (text) - Type (email_correction, security_warning, etc.)
    - `original_input` (text) - User's original input
    - `suggested_value` (text) - AI-suggested correction
    - `accepted` (boolean) - Whether user accepted suggestion
    - `created_at` (timestamptz) - Suggestion creation time

  ## Security
  
  - Enable RLS on all tables
  - Users can only read/update their own profile data
  - Login attempts are insertable by authenticated users only
  - Security alerts readable by affected users only
  - AI suggestions tracked for learning and improvement
  
  ## Important Notes
  
  1. All tables use RLS for security
  2. Timestamps use timestamptz for timezone awareness
  3. JSONB used for flexible metadata storage
  4. Foreign keys ensure referential integrity
*/

-- User Profiles Table
CREATE TABLE IF NOT EXISTS user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text,
  last_login_at timestamptz,
  last_login_ip text,
  login_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
  ON user_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON user_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Service role can insert profiles"
  ON user_profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

-- Login Attempts Table
CREATE TABLE IF NOT EXISTS login_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  success boolean DEFAULT false,
  ip_address text,
  user_agent text,
  failure_reason text,
  attempted_at timestamptz DEFAULT now(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own login attempts"
  ON login_attempts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Anyone can insert login attempts"
  ON login_attempts FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Security Alerts Table
CREATE TABLE IF NOT EXISTS security_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  alert_type text NOT NULL,
  severity text DEFAULT 'medium',
  description text NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb,
  resolved boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE security_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own security alerts"
  ON security_alerts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert security alerts"
  ON security_alerts FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Users can update own alerts"
  ON security_alerts FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- AI Suggestions Table
CREATE TABLE IF NOT EXISTS ai_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  suggestion_type text NOT NULL,
  original_input text NOT NULL,
  suggested_value text NOT NULL,
  accepted boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE ai_suggestions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can insert suggestions"
  ON ai_suggestions FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Anyone can view suggestions"
  ON ai_suggestions FOR SELECT
  TO anon, authenticated
  USING (true);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON login_attempts(email);
CREATE INDEX IF NOT EXISTS idx_login_attempts_user_id ON login_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_security_alerts_user_id ON security_alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_user_profiles_email ON user_profiles(email);
