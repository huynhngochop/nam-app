-- Giọng đọc AI (voice-tts), phần 2: nạp danh sách đoạn, nghe lại để kiểm chữ, manifest kèm thứ tự ưu tiên.
-- Phần 1 (bảng voice.jobs, voice.state, kho 'voice', cron 'voice-tts') ở 20261128_voice_tts_jobs.sql.
--
-- Vòng đời một đoạn: pending → running (đang đọc) → check (đã có tệp, chờ nghe lại) → done.
-- Nghe lại: máy chuyển giọng thành chữ rồi so với bài; lệch nhiều (đọc sót, đọc thừa, đọc sai) thì về pending đọc lại.
-- Đọc mãi vẫn lệch thì sau max_tries lần giữ bản khớp nhất (điểm ghi ở cột score để xem tay).

alter table voice.jobs drop constraint jobs_status_check;
alter table voice.jobs add constraint jobs_status_check
  check (status in ('pending','running','check','done','failed','obsolete'));
alter table voice.jobs add column if not exists score real;          -- độ khớp chữ lần nghe gần nhất (0–1)
alter table voice.jobs add column if not exists best_score real;     -- độ khớp tốt nhất đã có
alter table voice.jobs add column if not exists best_path text;      -- tệp của lần khớp tốt nhất
alter table voice.jobs add column if not exists heard text;          -- chữ nghe được (rút gọn), để soát tay
create index if not exists jobs_check on voice.jobs (next_at) where status = 'check';

insert into voice.state values ('seeded_at', to_jsonb('2000-01-01'::timestamptz)) on conflict do nothing;
update voice.state set value = value || '{"check_min": 0.85, "check_prefer": ["3.5-flash", "flash"]}'::jsonb
 where key = 'config';

-- Nạp danh sách từ ai-jobs.json. Chữ không đổi thì giữ trạng thái; chữ đổi thì đọc lại từ đầu;
-- đoạn không còn trong danh sách thì đánh dấu 'obsolete' (không đọc, không đóng gói).
create or replace function public.nc_voice_seed(p_app text, p_jobs jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_up int; v_old int;
begin
  insert into voice.jobs (id, app, item_id, part, parts, kind, item_hash, script, cue_ids, priority)
  select j->>'id', p_app, j->>'item', (j->>'part')::int, (j->>'parts')::int, j->>'kind', j->>'hash', j->>'script',
         array(select jsonb_array_elements_text(j->'cues')::int), (j->>'priority')::int
    from jsonb_array_elements(p_jobs) j
  on conflict (id) do update set
     status = case when voice.jobs.item_hash = excluded.item_hash and voice.jobs.script = excluded.script
                        and voice.jobs.status not in ('obsolete', 'failed')
                   then voice.jobs.status else 'pending' end,
     tries  = case when voice.jobs.item_hash = excluded.item_hash and voice.jobs.script = excluded.script
                        and voice.jobs.status not in ('obsolete', 'failed')
                   then voice.jobs.tries else 0 end,
     best_score = case when voice.jobs.script = excluded.script then voice.jobs.best_score end,
     best_path  = case when voice.jobs.script = excluded.script then voice.jobs.best_path end,
     next_at = case when voice.jobs.script = excluded.script then voice.jobs.next_at else now() end,
     item_hash = excluded.item_hash, script = excluded.script, cue_ids = excluded.cue_ids,
     parts = excluded.parts, kind = excluded.kind, priority = excluded.priority, updated_at = now();
  get diagnostics v_up = row_count;
  update voice.jobs set status = 'obsolete', updated_at = now()
   where app = p_app and status <> 'obsolete'
     and id not in (select j->>'id' from jsonb_array_elements(p_jobs) j);
  get diagnostics v_old = row_count;
  update voice.state set value = to_jsonb(now()) where key = 'seeded_at';
  return jsonb_build_object('upserted', v_up, 'obsolete', v_old);
end $$;

create or replace function public.nc_voice_seed_due()
returns boolean language sql stable security definer set search_path = '' as $$
  select (value #>> '{}')::timestamptz < now() - interval '6 hours' from voice.state where key = 'seeded_at';
$$;

-- Đọc xong: chờ nghe lại (chưa tính là xong).
create or replace function public.nc_voice_done(p_id text, p_path text, p_bytes int, p_ms int, p_model text, p_voice text)
returns void language sql security definer set search_path = '' as $$
  update voice.jobs set status = 'check', audio_path = p_path, bytes = p_bytes, ms = p_ms, model = p_model,
         voice_name = p_voice, error = null, next_at = now(), updated_at = now() where id = p_id;
$$;

-- Lấy một đoạn chờ nghe lại, giữ chỗ 10 phút.
create or replace function public.nc_voice_next_check()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j voice.jobs; v_cfg jsonb;
begin
  select * into j from voice.jobs where status = 'check' and next_at <= now()
   order by priority, id limit 1 for update skip locked;
  if not found then return null; end if;
  update voice.jobs set next_at = now() + interval '10 minutes' where id = j.id;
  select value into v_cfg from voice.state where key = 'config';
  return jsonb_build_object('id', j.id, 'script', j.script, 'path', j.audio_path, 'tries', j.tries,
                            'best_score', j.best_score, 'config', v_cfg);
end $$;

-- Kết quả nghe lại. p_score null = chưa nghe được (hết lượt, lỗi mạng): thử lại lúc p_retry_at.
create or replace function public.nc_voice_checked(p_id text, p_score real, p_heard text, p_path text,
                                                   p_retry_at timestamptz default null)
returns text language plpgsql security definer set search_path = '' as $$
declare j voice.jobs; v_min real; v_max int; v_keep_best boolean; v_status text;
begin
  select * into j from voice.jobs where id = p_id for update;
  if not found or j.status <> 'check' then return 'skip'; end if;
  if p_score is null then
    update voice.jobs set next_at = coalesce(p_retry_at, now() + interval '5 minutes'), updated_at = now() where id = p_id;
    return 'later';
  end if;
  select coalesce((value->>'check_min')::real, 0.85), coalesce((value->>'max_tries')::int, 6)
    into v_min, v_max from voice.state where key = 'config';
  v_status := case when p_score >= v_min or j.tries >= v_max then 'done' else 'pending' end;
  -- Hết số lần mà lần này kém hơn lần trước: giữ tệp của lần khớp nhất.
  v_keep_best := v_status = 'done' and j.best_path is not null and p_score < coalesce(j.best_score, -1);
  update voice.jobs set
     status = v_status,
     score = case when v_keep_best then j.best_score else p_score end,
     heard = left(p_heard, 2000),
     best_score = greatest(coalesce(j.best_score, -1), p_score),
     best_path = case when p_score >= coalesce(j.best_score, -1) then p_path else j.best_path end,
     audio_path = case when v_keep_best then j.best_path else p_path end,
     error = case when v_status = 'pending' then format('lệch chữ: %s', round(p_score::numeric, 2)) end,
     next_at = now(), updated_at = now()
   where id = p_id;
  return v_status;
end $$;

create or replace function public.nc_voice_manifest(p_app text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'updated', now(),
    'total', (select count(*) from voice.jobs where app = p_app and status <> 'obsolete'),
    'done',  (select count(*) from voice.jobs where app = p_app and status = 'done'),
    'failed',(select count(*) from voice.jobs where app = p_app and status = 'failed'),
    'paused_until', (select value from voice.state where key = 'paused_until'),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'item', item_id, 'part', part, 'parts', parts,
                       'hash', item_hash, 'cues', cue_ids, 'file', audio_path, 'bytes', bytes, 'ms', ms,
                       'model', model, 'voice', voice_name, 'priority', priority, 'score', score) order by item_id, part)
                      from voice.jobs where app = p_app and status = 'done'), '[]'::jsonb));
$$;

revoke all on function public.nc_voice_seed(text, jsonb), public.nc_voice_seed_due(), public.nc_voice_manifest(text),
  public.nc_voice_next_check(), public.nc_voice_checked(text, real, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.nc_voice_seed(text, jsonb), public.nc_voice_seed_due(), public.nc_voice_manifest(text),
  public.nc_voice_next_check(), public.nc_voice_checked(text, real, text, text, timestamptz) to service_role;

-- Cron gọi khi có đoạn chờ nghe lại, có đoạn đến lượt đọc, hoặc tới hạn nạp lại danh sách.
select cron.alter_job((select jobid from cron.job where jobname = 'voice-tts'), command := $cmd$
  select private.kick('voice-tts')
   where exists (select 1 from voice.jobs where status = 'check' and next_at <= now())
      or ((select (value #>> '{}')::timestamptz from voice.state where key = 'paused_until') <= now()
          and exists (select 1 from voice.jobs where status in ('pending','running') and next_at <= now()))
      or (select (value #>> '{}')::timestamptz from voice.state where key = 'seeded_at') < now() - interval '6 hours'
$cmd$);
