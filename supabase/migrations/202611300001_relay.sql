begin;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'in_review', 'done')),
  description text not null default '' check (char_length(description) <= 4000),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  due_date date,
  labels text[] not null default '{}' check (
    cardinality(labels) <= 8 and array_position(labels, null) is null
    and char_length(array_to_string(labels, ',')) <= 199
  ),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  user_id uuid not null default auth.uid(),
  body text not null check (char_length(btrim(body)) between 1 and 1500),
  created_at timestamptz not null default now(),
  foreign key (task_id, user_id) references public.tasks(id, user_id) on delete cascade
);

create table public.task_activity (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  user_id uuid not null,
  kind text not null check (kind in ('created', 'moved', 'edited')),
  from_status text,
  to_status text,
  created_at timestamptz not null default now(),
  foreign key (task_id, user_id) references public.tasks(id, user_id) on delete cascade
);

create index tasks_owner_created on public.tasks(user_id, created_at desc, id);
create index comments_task_created on public.task_comments(task_id, user_id, created_at);
create index activity_task_created on public.task_activity(task_id, user_id, created_at);

alter table public.tasks enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_activity enable row level security;

create policy task_owner_access on public.tasks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy read_own_comments on public.task_comments for select to authenticated
  using (user_id = (select auth.uid()));
create policy add_own_comments on public.task_comments for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy read_own_activity on public.task_activity for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.tasks, public.task_comments, public.task_activity
  from public, anon, authenticated;
grant select, delete on public.tasks to authenticated;
grant insert (title, status, description, priority, due_date, labels)
  on public.tasks to authenticated;
grant update (title, status, description, priority, due_date, labels)
  on public.tasks to authenticated;
grant select on public.task_comments, public.task_activity to authenticated;
grant insert (task_id, body) on public.task_comments to authenticated;

-- The trigger records changes in the same transaction as the task write.
create function public.record_task_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.task_activity (task_id, user_id, kind, to_status)
    values (new.id, new.user_id, 'created', new.status);
    return new;
  end if;

  if old.status is distinct from new.status then
    insert into public.task_activity (task_id, user_id, kind, from_status, to_status)
    values (new.id, new.user_id, 'moved', old.status, new.status);
  end if;

  if (old.title, old.description, old.priority, old.due_date, old.labels)
    is distinct from (new.title, new.description, new.priority, new.due_date, new.labels) then
    insert into public.task_activity (task_id, user_id, kind)
    values (new.id, new.user_id, 'edited');
  end if;

  return new;
end;
$$;

revoke all on function public.record_task_activity() from public, anon, authenticated;

create trigger task_activity_on_write
after insert or update on public.tasks
for each row execute function public.record_task_activity();

commit;
