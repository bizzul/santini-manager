-- Rollback di 20261211130000_task_data_collaudo.sql.
-- ATTENZIONE: cancella le date di collaudo eventualmente registrate.
-- Prima di eseguirlo, controllare quante righe ne hanno una:
-- select count(*) from public."Task" where data_collaudo is not null;
set local lock_timeout = '3s';

alter table public."Task" drop column if exists data_collaudo;

-- Verifica (atteso 0 righe):
-- select 1 from information_schema.columns
--  where table_schema = 'public' and table_name = 'Task' and column_name = 'data_collaudo';
