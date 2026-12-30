-- Supabase SQL Editor : lecture seule. Comparer deux relevés avant/après une
-- même séquence de jeu. Aucun SQL utilisateur, identifiant ou contenu de jeu.
WITH appels AS (
 SELECT (regexp_match(lower(query),
   '\m(combat_read|vital_state|rogue_book|table_updates|hero_reviews|board_live_read|board_read|table_heartbeat|current_game_session|session_events|book_action|inventory_action|magic_read|pending_bags|table_companions)\M'))[1] AS operation,
   calls,total_exec_time,max_exec_time,shared_blks_read,temp_blks_written
 FROM pg_stat_statements
 WHERE dbid=(SELECT oid FROM pg_database WHERE datname=current_database())
 AND query NOT ILIKE '%pg_stat_statements%'
), charge AS (
 SELECT count(*) FILTER(WHERE state='active') actifs,
 count(*) FILTER(WHERE wait_event_type='Lock') en_attente_verrou,
 count(*) FILTER(WHERE state='active' AND wait_event_type='IO') en_attente_io,
 count(*) FILTER(WHERE state LIKE 'idle in transaction%') transactions_inactives,
 count(*) FILTER(WHERE wait_event_type='Lock' AND cardinality(pg_blocking_pids(pid))>0) bloques,
 max(round(extract(epoch FROM now()-xact_start)::numeric,1)) transaction_max_s
 FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()
)
SELECT now() AS releve, operation, sum(calls) appels,
 round(sum(total_exec_time)::numeric,1) cumul_ms,
 round(sum(total_exec_time)::numeric/nullif(sum(calls),0),2) moyenne_ms,
 round(max(max_exec_time)::numeric,1) pic_ms,
 sum(shared_blks_read) blocs_lus,sum(temp_blks_written) blocs_temporaires,
 (SELECT to_jsonb(c) FROM charge c) instantane_base
FROM appels WHERE operation IS NOT NULL GROUP BY operation ORDER BY sum(total_exec_time) DESC;
