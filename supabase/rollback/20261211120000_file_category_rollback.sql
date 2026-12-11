-- Rollback di 20261211120000_file_category.sql.
-- ATTENZIONE: cancella le categorie eventualmente assegnate.
-- Prima di eseguirlo, controllare quante righe ne hanno una:
-- select count(*) from public."File" where category is not null;
set local lock_timeout = '3s';

alter table public."File" drop column if exists category;

-- Verifica (atteso 0 righe):
-- select 1 from information_schema.columns
--  where table_schema = 'public' and table_name = 'File' and column_name = 'category';
