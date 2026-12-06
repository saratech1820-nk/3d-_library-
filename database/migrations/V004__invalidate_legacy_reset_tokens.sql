-- Older applications disclosed the raw token in the unauthenticated reset response.
DELETE FROM password_reset_tokens WHERE used_at IS NULL;
