-- Student Project Organizer database
-- Run this in the Supabase SQL Editor.
-- Passwords are handled by Supabase Auth; never store them in this schema.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- HELPER FUNCTIONS

-- Keeps updated_at current when a row is edited.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 3. TABLES

-- Profiles (one per auth user)
CREATE TABLE IF NOT EXISTS public.profiles (
  id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name  text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  username   text NOT NULL CHECK (username ~ '^[A-Za-z0-9_]{3,20}$'),
  theme      text NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_key
  ON public.profiles (lower(username));

-- Subjects
CREATE TABLE IF NOT EXISTS public.subjects (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Required so activities can reference (id, user_id) as a composite key.
  CONSTRAINT subjects_id_user_id_key UNIQUE (id, user_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS subjects_user_name_lower_key
  ON public.subjects (user_id, lower(name));

-- Activities
CREATE TABLE IF NOT EXISTS public.activities (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id  uuid NOT NULL,
  title       text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  type        text NOT NULL DEFAULT 'Activity' CHECK (type IN ('Activity', 'Project')),
  deadline    date,
  status      text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed')),
  description text NOT NULL DEFAULT '',
  urgent      boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  -- Ensures the subject belongs to the same user as the activity.
  CONSTRAINT activities_subject_belongs_to_user
    FOREIGN KEY (subject_id, user_id)
    REFERENCES public.subjects (id, user_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS activities_user_deadline_idx
  ON public.activities (user_id, deadline);

CREATE INDEX IF NOT EXISTS activities_user_status_idx
  ON public.activities (user_id, status);

CREATE INDEX IF NOT EXISTS activities_subject_idx
  ON public.activities (subject_id);

-- 4 Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('overdue', 'today', 'soon')),
  is_read     boolean NOT NULL DEFAULT false,
  dismissed   boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (activity_id, kind)
);

CREATE INDEX IF NOT EXISTS notifications_user_visible_idx
  ON public.notifications (user_id, dismissed, is_read, created_at DESC);

-- TRIGGERS

-- updated_at triggers
DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS subjects_set_updated_at ON public.subjects;
CREATE TRIGGER subjects_set_updated_at
BEFORE UPDATE ON public.subjects
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS activities_set_updated_at ON public.activities;
CREATE TRIGGER activities_set_updated_at
BEFORE UPDATE ON public.activities
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create a profile when a user registers through Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, username)
  VALUES (
    NEW.id,
    coalesce(NEW.raw_user_meta_data ->> 'full_name', 'New Student'),
    coalesce(NEW.raw_user_meta_data ->> 'username', 'user_' || substr(NEW.id::text, 1, 8))
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ROW LEVEL SECURITY
-- Each signed-in user can access only their own records.

ALTER TABLE public.profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (id = auth.uid());

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Subjects
DROP POLICY IF EXISTS subjects_own ON public.subjects;
CREATE POLICY subjects_own ON public.subjects
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Activities
DROP POLICY IF EXISTS activities_own ON public.activities;
CREATE POLICY activities_own ON public.activities
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Notifications
DROP POLICY IF EXISTS notifications_own ON public.notifications;
CREATE POLICY notifications_own ON public.notifications
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

  