-- Rollback di 20261211150000_documenti_piano_pagamento.sql.
-- ATTENZIONE: le conferme perdono il piano strutturato; resta il testo
-- «Pagamento» composto dal piano, da cui le fatture d'acconto leggono di
-- nuovo solo la prima percentuale (una rata). Le fatture già emesse non
-- cambiano (rata registrata in documenti.fatturazione).
-- Prima di eseguirlo, contare le conferme coinvolte:
-- select count(*) from public.documenti where piano_pagamento is not null;
set local lock_timeout = '3s';

alter table public.documenti drop column if exists piano_pagamento;

-- Verifica (atteso 0 righe):
-- select 1 from information_schema.columns
--  where table_schema = 'public' and table_name = 'documenti' and column_name = 'piano_pagamento';
