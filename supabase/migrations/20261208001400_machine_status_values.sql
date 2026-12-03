-- New machine states. (Enum values must be committed before use, so the data
-- changes that use them live in the next migration.)
alter type public.machine_status add value if not exists 'crashed';
alter type public.machine_status add value if not exists 'maintenance';
