create table if not exists learner_progress (
  user_sub text not null,
  stage text not null,
  xp integer not null default 0,
  streak integer not null default 0,
  last_goal_date text,
  daily_xp integer not null default 0,
  daily_date text,
  daily_goal integer not null default 40,
  completed_lessons jsonb not null default '[]'::jsonb,
  unlocked_units jsonb not null default '[]'::jsonb,
  badges jsonb not null default '[]'::jsonb,
  note_stats jsonb not null default '{}'::jsonb,
  sound_on boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_sub, stage)
);
