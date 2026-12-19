-- Only server routes using the service role read and replace the latest reports.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kiosk-health','kiosk-health',false,131072,array['application/json'])
on conflict (id) do nothing;
