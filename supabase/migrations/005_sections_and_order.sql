-- Secciones generales (oficina, coche…) además de inmuebles, y orden manual de los recurrentes.
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pega este archivo → Run. Una sola vez.
-- (Un proyecto nuevo no lo necesita: schema.sql ya lo incluye.)

create type section_kind as enum ('inmueble', 'general');
alter table properties add column kind section_kind not null default 'inmueble';
alter table recurrings add column position integer not null default 0;
