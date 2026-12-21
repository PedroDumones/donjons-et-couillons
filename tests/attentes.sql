-- Diagnostic facultatif pendant un ralentissement. Aucune donnée de jeu ni texte de requête en sortie.
BEGIN READ ONLY;
WITH activity AS (
 SELECT coalesce(substring(lower(query) FROM
   '\m(table_updates|vital_state|vital_action|board_read|board_edit|combat_read|combat_action|combat_reinforcement|attack_action|magic_read|magic_action|table_companions|session_events|table_heartbeat|current_game_session|pending_bags|hero_reviews|book_action)\M'),'autre') AS operation,
   wait_event_type, wait_event, query_start, cardinality(pg_blocking_pids(pid))>0 AS blocked
 FROM pg_stat_activity
 WHERE datname=current_database() AND backend_type='client backend'
 AND pid<>pg_backend_pid() AND state='active'
)
SELECT operation, coalesce(wait_event_type,'aucune attente signalée') AS type_attente,
 wait_event AS evenement, count(*) AS actifs, count(*) FILTER(WHERE blocked) AS bloques,
 round(extract(epoch FROM statement_timestamp()-min(query_start))*1000) AS duree_max_ms
FROM activity GROUP BY operation,wait_event_type,wait_event ORDER BY duree_max_ms DESC;
COMMIT;
