begin;
alter table public.tool_categories add column if not exists sample_image text;
alter table public.tool_categories add column if not exists description text;

create or replace function public.manage_tool_category_details(p_actor uuid,p_data jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor_name text;
  op text := p_data->>'action';
  cid uuid := (p_data->>'category_id')::uuid;
  title text := btrim(p_data->>'name');
  photo text := p_data->>'image';
  details text := nullif(btrim(p_data->>'description'),'');
  previous public.tool_categories%rowtype;
begin
  select username into actor_name from public.app_users
    where id=p_actor and role='admin' and status='approved' and must_change_password is not true for share;
  if not found then raise insufficient_privilege; end if;
  if length(details)>500 then raise invalid_parameter_value; end if;
  if photo is not null and (length(photo)>60000 or photo !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+={0,2}$') then
    raise invalid_parameter_value;
  end if;
  if op='category' then
    insert into public.tool_categories(name,created_by,sample_image,description) values(title,p_actor,photo,details) returning id into cid;
  elsif op in ('category_photo','category_edit','category_delete') then
    select * into previous from public.tool_categories where id=cid for update;
    if not found then raise serialization_failure; end if;
    title := previous.name;
    if op='category_delete' then
      delete from public.tool_categories where id=cid; -- tools.category_id FK protects assigned categories
    elsif op='category_edit' then
      photo := coalesce(photo,previous.sample_image);
      update public.tool_categories set description=details,sample_image=photo where id=cid;
    else
      details := previous.description;
      update public.tool_categories set sample_image=photo where id=cid;
    end if;
  else
    raise invalid_parameter_value;
  end if;
  insert into public.admin_account_audit(actor_id,actor_username,target_id,target_label,action,old_values,new_values)
  values(p_actor,actor_name,cid,title,'tool_category',
    case when op<>'category' then jsonb_build_object('name',title,'description',previous.description,'has_photo',previous.sample_image is not null,'operation',op) end,
    case when op<>'category_delete' then jsonb_build_object('name',title,'description',details,'has_photo',photo is not null,'operation',op) end);
  return cid;
end $$;
revoke all on function public.manage_tool_category_details(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.manage_tool_category_details(uuid,jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
