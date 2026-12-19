-- A username and password for the owner portal, next to Sign in with Google.
--
-- Created by an owner who is already signed in with Google, from Settings, and
-- tied to that Google email: signing in with the password gives exactly the
-- session Google would, and switching off the email in owner_allowed_emails
-- shuts both doors. Stored as a salted scrypt hash, never the password. Read
-- and written by the server only: no policies, so no browser can see a row.

CREATE TABLE IF NOT EXISTS public.owner_password_logins (
  -- The Google email this login belongs to (owner_allowed_emails.email).
  email TEXT PRIMARY KEY,
  -- Lowercase, what is typed on the login page.
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  -- Wrong passwords in a row; reset by a right one or by a lockout.
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  -- After too many wrong passwords, password sign-in waits until this time.
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.owner_password_logins ENABLE ROW LEVEL SECURITY;
