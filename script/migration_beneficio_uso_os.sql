-- Benefício — bloco 3: uso e estorno automáticos pela OS.
-- Execute depois de migration_beneficio_alinhamento.sql e ANTES do deploy.

begin;

-- Serviços que esta OS concede de graça. Fica na própria OS para que o status e
-- o consumo do saldo sejam gravados na mesma transação.
alter table public.ordens_de_servico
  add column if not exists beneficio_servicos uuid[] not null default '{}';

create or replace function public.sincronizar_beneficio_os()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_servicos uuid[] := '{}';
  v_servico uuid;
  v_nome text;
  v_contrato record;
  v_usados integer;
  v_registrado boolean;
begin
  if new.status = 'finalizada' then
    v_servicos := new.beneficio_servicos;
  end if;

  -- Devolve o que deixou de valer: OS reaberta/cancelada, serviço retirado ou
  -- troca de cliente/veículo.
  update public.beneficio_usos u
  set estornado_em = now(), estorno_motivo = 'OS alterada, reaberta ou cancelada'
  from public.beneficio_contratos c
  where c.id = u.contrato_id
    and u.os_id = new.id
    and u.estornado_em is null
    and (
      u.servico_id is null
      or not (u.servico_id = any (v_servicos))
      or c.veiculo_id is distinct from new.veiculo_id
      or c.cliente_id is distinct from new.cliente_id
    );

  for v_servico in select distinct s.id from unnest(v_servicos) as s(id) where s.id is not null loop
    -- Salvar novamente uma OS finalizada não consome outra vez.
    continue when exists (
      select 1 from public.beneficio_usos
      where os_id = new.id and servico_id = v_servico and estornado_em is null
    );

    select nome into v_nome from public.servicos
    where id = v_servico and participa_beneficio;
    if not found then
      raise exception 'Um serviço desta OS não faz mais parte do benefício. Recarregue a página e confira os valores.';
    end if;

    v_registrado := false;
    for v_contrato in
      select c.id, c.usos_total
      from public.beneficio_contratos c
      where c.veiculo_id = new.veiculo_id
        and c.cliente_id = new.cliente_id
        and c.cancelado_em is null
        and c.valido_ate >= v_hoje
        and c.criado_em <= case when tg_op = 'INSERT' then now() else new.criado_em end
      order by c.valido_ate, c.numero
      for update
    loop
      -- Contado depois do bloqueio: duas OS não gastam o mesmo saldo.
      select count(*) into v_usados from public.beneficio_usos
      where contrato_id = v_contrato.id and estornado_em is null;

      if v_usados < v_contrato.usos_total then
        insert into public.beneficio_usos (
          contrato_id, os_id, servico_id, os_numero, servico_nome, utilizado_em, registrado_por
        ) values (
          v_contrato.id, new.id, v_servico, new.numero, v_nome,
          -- OS reaberta e finalizada de novo mantém a data original.
          coalesce((
            select min(utilizado_em) from public.beneficio_usos
            where contrato_id = v_contrato.id and os_id = new.id and servico_id = v_servico
          ), now()),
          auth.uid()
        );
        v_registrado := true;
        exit;
      end if;
    end loop;

    if not v_registrado then
      raise exception 'O benefício não está mais disponível para "%". Recarregue a página e confira os valores.', v_nome;
    end if;
  end loop;

  return null;
end;
$$;

create or replace function public.estornar_beneficio_os_excluida()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.beneficio_usos
  set estornado_em = now(), estorno_motivo = 'OS excluída'
  where os_id = old.id and estornado_em is null;
  return old;
end;
$$;

revoke all on function public.sincronizar_beneficio_os() from public, anon, authenticated;
revoke all on function public.estornar_beneficio_os_excluida() from public, anon, authenticated;

drop trigger if exists ordens_beneficio_sincronizar on public.ordens_de_servico;
create trigger ordens_beneficio_sincronizar
after insert or update of status, cliente_id, veiculo_id, beneficio_servicos
on public.ordens_de_servico
for each row execute function public.sincronizar_beneficio_os();

drop trigger if exists ordens_beneficio_estornar_exclusao on public.ordens_de_servico;
create trigger ordens_beneficio_estornar_exclusao
before delete on public.ordens_de_servico
for each row execute function public.estornar_beneficio_os_excluida();

commit;
