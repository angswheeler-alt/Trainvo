-- Trainvo: one-time setup code for a client's first sign-in, plus small hardening.
-- Paste all of this into Supabase -> SQL Editor -> New query, then click Run. Safe to run more than once.

-- 1. A 6-character code for every client
create or replace function public.new_setup_code() returns text language sql volatile set search_path to '' as $$
  select substr(upper(translate(encode(extensions.gen_random_bytes(9),'base64'),'+/=0O1IL','XYZ2Q3JK')),1,6) $$;
grant execute on function public.new_setup_code() to authenticated;
alter table public.clients add column if not exists setup_code text;
update public.clients set setup_code = public.new_setup_code() where setup_code is null;
alter table public.clients alter column setup_code set default public.new_setup_code();
alter table public.clients alter column setup_code set not null;

-- 2. Resetting a PIN always makes a new code
create or replace function public.clients_new_code_on_reset() returns trigger language plpgsql set search_path to '' as $$
begin
  if new.pin_hash is null and old.pin_hash is not null and new.setup_code is not distinct from old.setup_code then
    new.setup_code := public.new_setup_code();
  end if;
  return new;
end $$;
drop trigger if exists clients_new_code_on_reset on public.clients;
create trigger clients_new_code_on_reset before update on public.clients for each row execute function public.clients_new_code_on_reset();

-- 3. Client sign-in: no PIN yet means the setup code is required (wrong codes count toward the 5-try lock)
drop function if exists public.client_login(text, text, text, text);
create or replace function public.client_login(p_first text, p_last text, p_trainer text default null, p_pin text default null, p_code text default null)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare k text := public.name_key(coalesce(p_first,'') || ' ' || coalesce(p_last,'')); n int; c public.clients;
begin
  if length(trim(coalesce(p_first,''))) = 0 or length(trim(coalesce(p_last,''))) = 0 then return jsonb_build_object('error','missing'); end if;
  select count(*) into n from public.clients cc left join public.trainers t on t.id = cc.trainer_id
   where cc.name_key = k and cc.client_access and coalesce(t.active,false)
     and (p_trainer is null or public.name_key(t.name) like public.name_key(p_trainer) || '%');
  if n = 0 then return jsonb_build_object('error','not_found'); end if;
  if n > 1 then return jsonb_build_object('error','ambiguous'); end if;
  select cc.* into c from public.clients cc left join public.trainers t on t.id = cc.trainer_id
   where cc.name_key = k and cc.client_access and coalesce(t.active,false)
     and (p_trainer is null or public.name_key(t.name) like public.name_key(p_trainer) || '%');
  if c.pin_lock is not null and c.pin_lock > now() then return jsonb_build_object('error','locked', 'minutes', ceil(extract(epoch from (c.pin_lock - now())) / 60)); end if;
  if c.pin_hash is null then
    if p_code is null or length(trim(p_code)) = 0 then return jsonb_build_object('need_code', true); end if;
    if upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')) = c.setup_code then
      update public.clients set pin_fail = 0, pin_lock = null where id = c.id;
      return jsonb_build_object('token', c.client_token, 'setup', true);
    end if;
    update public.clients set pin_fail = case when pin_fail + 1 >= 5 then 0 else pin_fail + 1 end,
                              pin_lock = case when pin_fail + 1 >= 5 then now() + interval '15 minutes' else null end where id = c.id;
    return jsonb_build_object('error', case when c.pin_fail + 1 >= 5 then 'locked' else 'bad_code' end, 'left', greatest(0, 4 - c.pin_fail), 'minutes', 15);
  end if;
  if p_pin is null or length(p_pin) = 0 then return jsonb_build_object('need_pin', true); end if;
  if extensions.crypt(p_pin, c.pin_hash) = c.pin_hash then
    update public.clients set pin_fail = 0, pin_lock = null where id = c.id;
    return jsonb_build_object('token', c.client_token);
  end if;
  update public.clients set pin_fail = case when pin_fail + 1 >= 5 then 0 else pin_fail + 1 end,
                            pin_lock = case when pin_fail + 1 >= 5 then now() + interval '15 minutes' else null end where id = c.id;
  return jsonb_build_object('error', case when c.pin_fail + 1 >= 5 then 'locked' else 'bad_pin' end, 'left', greatest(0, 4 - c.pin_fail), 'minutes', 15);
end $function$;
grant execute on function public.client_login(text, text, text, text, text) to anon, authenticated;

-- 4. Trainer-only functions: signed-in trainers only (they already refused signed-out calls)
revoke execute on function public.create_invite(text) from anon, public;
revoke execute on function public.list_invites() from anon, public;
revoke execute on function public.set_join_code(boolean, boolean) from anon, public;
revoke execute on function public.delete_my_trainer_account() from anon, public;
revoke execute on function public.redeem_invite(text, text) from anon, public;
revoke execute on function public.trainer_status() from anon, public;
grant execute on function public.create_invite(text), public.list_invites(), public.set_join_code(boolean, boolean),
  public.delete_my_trainer_account(), public.redeem_invite(text, text), public.trainer_status() to authenticated;

-- 5. Faster invite lookups
create index if not exists invites_created_by_idx on public.invites(created_by);
create index if not exists invites_used_by_idx on public.invites(used_by);
