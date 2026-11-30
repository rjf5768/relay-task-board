-- Run on a development Supabase project after the migration. Rolls back all fixtures.
begin;
set local plpgsql.check_asserts = on;

insert into auth.users (id, is_anonymous) values
  ('10000000-0000-4000-8000-000000000001', true),
  ('20000000-0000-4000-8000-000000000002', true);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

do $$
declare
  task_id uuid;
begin
  insert into public.tasks (title) values ('Isolation test') returning id into task_id;
  perform set_config('relay.test_task', task_id::text, true);
  assert (select user_id from public.tasks where id = task_id) = auth.uid();
  insert into public.task_comments (task_id, body) values (task_id, 'Owner comment');
  update public.tasks set status = 'in_progress', priority = 'high' where id = task_id;
  assert (select count(*) from public.task_activity where task_activity.task_id = current_setting('relay.test_task')::uuid) = 3;
  assert exists (
    select 1 from public.task_activity where task_activity.task_id = current_setting('relay.test_task')::uuid
    and kind = 'moved' and from_status = 'todo' and to_status = 'in_progress'
  );
  begin
    update public.tasks set user_id = '20000000-0000-4000-8000-000000000002' where id = task_id;
    raise exception 'Owner change unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.task_activity (task_id, user_id, kind) values (task_id, auth.uid(), 'edited');
    raise exception 'Direct activity write unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);

do $$
declare
  target uuid := current_setting('relay.test_task')::uuid;
  affected integer;
begin
  insert into public.tasks (title) values ('Second guest task');
  assert (select count(*) from public.tasks) = 1;
  assert not exists (select 1 from public.tasks where id = target);
  assert not exists (select 1 from public.task_comments where task_id = target);
  assert not exists (select 1 from public.task_activity where task_id = target);
  update public.tasks set status = 'done' where id = target;
  get diagnostics affected = row_count;
  assert affected = 0;
  delete from public.tasks where id = target;
  get diagnostics affected = row_count;
  assert affected = 0;
  begin
    insert into public.task_comments (task_id, body) values (target, 'Cross-guest comment');
    raise exception 'Cross-guest comment unexpectedly succeeded';
  exception when foreign_key_violation then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
do $$
declare
  target uuid := current_setting('relay.test_task')::uuid;
begin
  assert (select count(*) from public.tasks) = 1;
  assert (select status from public.tasks where id = target) = 'in_progress';
  assert (select count(*) from public.task_comments where task_id = target) = 1;
  delete from public.tasks where id = target;
  assert not exists (select 1 from public.task_comments where task_id = target);
  assert not exists (select 1 from public.task_activity where task_id = target);
end;
$$;

set local role anon;
do $$
begin
  begin
    perform id from public.tasks;
    raise exception 'Unauthenticated task read unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
