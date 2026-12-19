-- Per-station decoded cover backups, delivered through authenticated kiosk state only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kiosk-artwork','kiosk-artwork',false,2097152,array['application/json'])
on conflict (id) do nothing;
