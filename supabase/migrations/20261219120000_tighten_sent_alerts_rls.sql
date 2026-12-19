-- Tighten public.sent_alerts RLS: authenticated users should only SELECT their own rows.
-- All inserts/updates/deletes are performed by service_role (sendTelegramAlerts / delete-account).
drop policy if exists "Users can insert their sent alerts"
  on public.sent_alerts;

drop policy if exists "Users can delete their sent alerts"
  on public.sent_alerts;
