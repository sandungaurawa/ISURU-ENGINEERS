begin;

-- Keep each old QR value for reconciliation. References and historical audit labels stay intact.
alter table public.tools alter column code drop expression;
alter table public.tools add column legacy_code text;
update public.tools set legacy_code=code;
create unique index tools_code_ci on public.tools(lower(code));

create function public.allocate_tool_code(tool_name text) returns text
language plpgsql set search_path = public, pg_temp as $$
declare
  words text[];
  stem text;
  n integer := 1;
begin
  words := regexp_split_to_array(trim(regexp_replace(
    regexp_replace(tool_name,'^\s*QA[ _-]+','','i'),'[^A-Za-z0-9]+',' ','g')), ' +');
  -- Two initials for multi-word tools, up to three letters for a single word.
  stem := 'TL-' || upper(case
    when coalesce(words[1],'')='' then 'GEN'
    when words[2] is null then left(words[1],3)
    else left(words[1],1) || left(words[2],1)
  end) || '-';
  -- Similar names share a sequence. Never recycle numbers for retired tools.
  perform pg_advisory_xact_lock(hashtext(stem));
  select coalesce(max(substring(code from length(stem)+1)::integer),0)+1 into n
    from public.tools where code ~ ('^' || stem || '[0-9]+$');
  return stem || lpad(n::text,greatest(3,length(n::text)),'0');
end;
$$;
revoke all on function public.allocate_tool_code(text) from public,anon,authenticated;

do $$
declare asset record;
begin
  for asset in select id,name from public.tools order by created_at,id loop
    update public.tools set code=public.allocate_tool_code(asset.name) where id=asset.id;
  end loop;
end;
$$;
alter table public.tools alter column code set not null;

create function public.assign_tool_code() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.code := public.allocate_tool_code(new.name);
  return new;
end;
$$;
revoke all on function public.assign_tool_code() from public,anon,authenticated;
create trigger assign_tool_code before insert on public.tools
  for each row execute function public.assign_tool_code();
commit;
