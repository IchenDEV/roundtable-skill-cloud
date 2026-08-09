-- Durable turn persistence: versioned sessions, idempotent step commits, append-only message history.

alter table public.roundtable_sessions add column if not exists version bigint not null default 0;
alter table public.roundtable_sessions add column if not exists last_idempotency_key uuid;

alter table public.roundtable_messages add column if not exists message_id uuid default gen_random_uuid();
alter table public.roundtable_messages add column if not exists round_no int;
alter table public.roundtable_messages add column if not exists turn_step text;

update public.roundtable_messages
set message_id = gen_random_uuid()
where message_id is null;

alter table public.roundtable_messages alter column message_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'roundtable_messages_round_no_check'
      and conrelid = 'public.roundtable_messages'::regclass
  ) then
    alter table public.roundtable_messages
      add constraint roundtable_messages_round_no_check check (round_no is null or round_no >= 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'roundtable_messages_turn_step_check'
      and conrelid = 'public.roundtable_messages'::regclass
  ) then
    alter table public.roundtable_messages
      add constraint roundtable_messages_turn_step_check check (
        turn_step is null or turn_step in (
          'moderator_open',
          'participant',
          'moderator_judge',
          'moderator_wrap',
          'synthesis'
        )
      );
  end if;
end $$;

create unique index if not exists roundtable_messages_session_message_uidx
  on public.roundtable_messages (session_id, message_id);

create unique index if not exists roundtable_messages_session_position_uidx
  on public.roundtable_messages (session_id, position_idx);

create index if not exists roundtable_sessions_user_updated_idx
  on public.roundtable_sessions (user_id, updated_at desc);

create index if not exists roundtable_messages_user_id_idx
  on public.roundtable_messages (user_id);

drop policy if exists "sessions_all_own" on public.roundtable_sessions;
create policy "sessions_all_own"
  on public.roundtable_sessions for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "messages_all_own" on public.roundtable_messages;
create policy "messages_all_own"
  on public.roundtable_messages for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.persist_roundtable_state(
  p_session_id uuid,
  p_topic text,
  p_mode text,
  p_participant_skill_ids text[],
  p_max_rounds int,
  p_current_round int,
  p_phase text,
  p_moderator_memory text,
  p_synthesis text,
  p_run_checkpoint jsonb,
  p_messages jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_written int;
begin
  if v_user_id is null then
    raise exception 'persist_roundtable_state requires auth';
  end if;

  insert into public.roundtable_sessions (
    id,
    user_id,
    topic,
    mode,
    participant_skill_ids,
    max_rounds,
    current_round,
    phase,
    moderator_memory,
    synthesis,
    run_checkpoint,
    updated_at
  )
  values (
    p_session_id,
    v_user_id,
    p_topic,
    p_mode,
    coalesce(p_participant_skill_ids, '{}'::text[]),
    p_max_rounds,
    p_current_round,
    p_phase,
    coalesce(p_moderator_memory, ''),
    p_synthesis,
    p_run_checkpoint,
    now()
  )
  on conflict (id) do update
  set
    topic = excluded.topic,
    mode = excluded.mode,
    participant_skill_ids = excluded.participant_skill_ids,
    max_rounds = excluded.max_rounds,
    current_round = excluded.current_round,
    phase = excluded.phase,
    moderator_memory = excluded.moderator_memory,
    synthesis = excluded.synthesis,
    run_checkpoint = excluded.run_checkpoint,
    updated_at = excluded.updated_at
  where public.roundtable_sessions.user_id = v_user_id;

  get diagnostics v_written = row_count;
  if v_written <> 1 then
    raise exception 'roundtable_session_unavailable';
  end if;

  if jsonb_typeof(coalesce(p_messages, '[]'::jsonb)) = 'array'
    and jsonb_array_length(coalesce(p_messages, '[]'::jsonb)) > 0 then
    insert into public.roundtable_messages (
      session_id,
      user_id,
      message_id,
      role,
      skill_id,
      content,
      content_hash,
      round_no,
      turn_step,
      position_idx
    )
    select
      p_session_id,
      v_user_id,
      coalesce(m.message_id, gen_random_uuid()),
      m.role,
      m.skill_id,
      m.content,
      m.content_hash,
      m.round_no,
      m.turn_step,
      m.position_idx
    from jsonb_to_recordset(p_messages) as m(
      message_id uuid,
      role text,
      skill_id text,
      content text,
      content_hash text,
      round_no int,
      turn_step text,
      position_idx int
    )
    on conflict (session_id, position_idx) do update
    set
      role = excluded.role,
      skill_id = excluded.skill_id,
      content = excluded.content,
      content_hash = excluded.content_hash,
      round_no = excluded.round_no,
      turn_step = excluded.turn_step;
  end if;
end;
$$;

create or replace function public.persist_roundtable_step(
  p_session_id uuid,
  p_expected_version bigint,
  p_idempotency_key uuid,
  p_topic text,
  p_mode text,
  p_participant_skill_ids text[],
  p_max_rounds int,
  p_current_round int,
  p_phase text,
  p_moderator_memory text,
  p_synthesis text,
  p_run_checkpoint jsonb,
  p_messages jsonb
)
returns table(version bigint, replayed boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_current_version bigint;
  v_last_key uuid;
  v_written int;
begin
  if v_user_id is null then
    raise exception 'persist_roundtable_step requires auth';
  end if;

  select s.version, s.last_idempotency_key
  into v_current_version, v_last_key
  from public.roundtable_sessions as s
  where s.id = p_session_id and s.user_id = v_user_id
  for update;

  if found and v_last_key = p_idempotency_key then
    return query select v_current_version, true;
    return;
  end if;

  if found and v_current_version <> p_expected_version then
    raise exception 'roundtable_version_conflict expected %, actual %', p_expected_version, v_current_version
      using errcode = '40001';
  end if;

  if not found and p_expected_version <> 0 then
    raise exception 'roundtable_version_conflict expected %, actual 0', p_expected_version
      using errcode = '40001';
  end if;

  insert into public.roundtable_sessions (
    id,
    user_id,
    topic,
    mode,
    participant_skill_ids,
    max_rounds,
    current_round,
    phase,
    moderator_memory,
    synthesis,
    run_checkpoint,
    version,
    last_idempotency_key,
    updated_at
  )
  values (
    p_session_id,
    v_user_id,
    p_topic,
    p_mode,
    coalesce(p_participant_skill_ids, '{}'::text[]),
    p_max_rounds,
    p_current_round,
    p_phase,
    coalesce(p_moderator_memory, ''),
    p_synthesis,
    p_run_checkpoint,
    1,
    p_idempotency_key,
    now()
  )
  on conflict (id) do update
  set
    topic = excluded.topic,
    mode = excluded.mode,
    participant_skill_ids = excluded.participant_skill_ids,
    max_rounds = excluded.max_rounds,
    current_round = excluded.current_round,
    phase = excluded.phase,
    moderator_memory = excluded.moderator_memory,
    synthesis = excluded.synthesis,
    run_checkpoint = excluded.run_checkpoint,
    version = public.roundtable_sessions.version + 1,
    last_idempotency_key = p_idempotency_key,
    updated_at = excluded.updated_at
  where public.roundtable_sessions.user_id = v_user_id;

  get diagnostics v_written = row_count;
  if v_written <> 1 then
    raise exception 'roundtable_session_unavailable';
  end if;

  if jsonb_typeof(coalesce(p_messages, '[]'::jsonb)) = 'array'
    and jsonb_array_length(coalesce(p_messages, '[]'::jsonb)) > 0 then
    insert into public.roundtable_messages (
      session_id,
      user_id,
      message_id,
      role,
      skill_id,
      content,
      content_hash,
      round_no,
      turn_step,
      position_idx
    )
    select
      p_session_id,
      v_user_id,
      coalesce(m.message_id, gen_random_uuid()),
      m.role,
      m.skill_id,
      m.content,
      m.content_hash,
      m.round_no,
      m.turn_step,
      m.position_idx
    from jsonb_to_recordset(p_messages) as m(
      message_id uuid,
      role text,
      skill_id text,
      content text,
      content_hash text,
      round_no int,
      turn_step text,
      position_idx int
    )
    on conflict (session_id, message_id) do nothing;
  end if;

  return query
    select s.version, false
    from public.roundtable_sessions as s
    where s.id = p_session_id and s.user_id = v_user_id;
end;
$$;
