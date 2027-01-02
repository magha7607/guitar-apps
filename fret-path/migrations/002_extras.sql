-- Additive only. Older app versions ignore both columns and keep working.
-- extras: practice history, best tempos, best streak and placement result.
-- revision: lets concurrent saves detect each other instead of overwriting.
alter table learner_progress add column if not exists extras jsonb not null default '{}'::jsonb;
alter table learner_progress add column if not exists revision integer not null default 0;
