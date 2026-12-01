-- Benefício "1 ano de alinhamento grátis" — bloco 1: base de dados e regras.
-- Migration aditiva. Não cria triggers nem altera o fluxo de ordens de serviço.
-- Aplicar ANTES do deploy: a tela de Serviços passa a ler servicos.participa_beneficio.

begin;

alter table public.servicos
  add column if not exists participa_beneficio boolean not null default false;

create table if not exists public.beneficio_contratos (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity unique,
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  veiculo_id uuid not null references public.veiculos (id) on delete restrict,
  -- Cópia dos dados do contrato: edições no cadastro não mudam o que foi assinado.
  beneficiario_nome text not null,
  beneficiario_documento text not null,
  beneficiario_telefone text null,
  veiculo_descricao text not null,
  veiculo_placa text not null,
  texto_versao text not null default 'v1',
  data_servico date not null,
  assinado_em date not null,
  valido_ate date not null,
  usos_total smallint not null default 4 check (usos_total > 0),
  ativado_por uuid not null,
  criado_em timestamptz not null default now(),
  cancelado_em timestamptz null,
  cancelado_por uuid null,
  cancelamento_motivo text null,
  constraint beneficio_contratos_datas_check
    check (data_servico <= assinado_em and valido_ate > assinado_em),
  constraint beneficio_contratos_cancelamento_check check (
    (cancelado_em is null and cancelado_por is null and cancelamento_motivo is null)
    or (cancelado_em is not null and cancelado_por is not null
      and cancelamento_motivo is not null and trim(cancelamento_motivo) <> '')
  )
);

create index if not exists idx_beneficio_contratos_cliente
  on public.beneficio_contratos (cliente_id);
create index if not exists idx_beneficio_contratos_veiculo
  on public.beneficio_contratos (veiculo_id);

create table if not exists public.beneficio_usos (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references public.beneficio_contratos (id) on delete restrict,
  -- OS e serviço podem ser excluídos; o histórico permanece pelas cópias.
  os_id uuid null references public.ordens_de_servico (id) on delete set null,
  servico_id uuid null references public.servicos (id) on delete set null,
  os_numero text null,
  servico_nome text not null,
  utilizado_em timestamptz not null default now(),
  registrado_por uuid null,
  estornado_em timestamptz null,
  estorno_motivo text null
);

create index if not exists idx_beneficio_usos_contrato
  on public.beneficio_usos (contrato_id);
-- Salvar a mesma OS novamente não pode contar o mesmo serviço duas vezes.
create unique index if not exists beneficio_usos_os_servico_ativo_uidx
  on public.beneficio_usos (os_id, servico_id)
  where estornado_em is null;

create or replace function public.beneficio_papel_atual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select papel from public.perfis
  where id = auth.uid() and ativo and papel in ('admin', 'colaborador');
$$;

alter table public.beneficio_contratos enable row level security;
alter table public.beneficio_usos enable row level security;

drop policy if exists beneficio_contratos_select on public.beneficio_contratos;
create policy beneficio_contratos_select on public.beneficio_contratos
  for select to authenticated using (public.beneficio_papel_atual() is not null);

drop policy if exists beneficio_usos_select on public.beneficio_usos;
create policy beneficio_usos_select on public.beneficio_usos
  for select to authenticated using (public.beneficio_papel_atual() is not null);

-- Escrita somente pelas funções abaixo, que validam as regras.
revoke all on public.beneficio_contratos, public.beneficio_usos from anon, authenticated;
grant select on public.beneficio_contratos, public.beneficio_usos to authenticated;

create or replace view public.beneficio_contratos_saldo
with (security_invoker = true)
as
select
  c.*,
  u.usados,
  greatest(c.usos_total - u.usados, 0) as usos_restantes,
  case
    when c.cancelado_em is not null then 'cancelado'
    when c.valido_ate < (now() at time zone 'America/Sao_Paulo')::date then 'vencido'
    when u.usados >= c.usos_total then 'esgotado'
    else 'ativo'
  end as situacao
from public.beneficio_contratos c
cross join lateral (
  select count(*)::integer as usados
  from public.beneficio_usos
  where contrato_id = c.id and estornado_em is null
) u;

revoke all on public.beneficio_contratos_saldo from anon, authenticated;
grant select on public.beneficio_contratos_saldo to authenticated;

create or replace function public.ativar_beneficio(
  p_cliente_id uuid,
  p_veiculo_id uuid,
  p_data_servico date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_data date := coalesce(p_data_servico, v_hoje);
  v_cliente public.clientes%rowtype;
  v_veiculo public.veiculos%rowtype;
  v_id uuid;
begin
  if public.beneficio_papel_atual() is null then
    raise exception 'Sem permissão para ativar o benefício.' using errcode = '42501';
  end if;

  if v_data > v_hoje then
    raise exception 'A data do serviço não pode estar no futuro.';
  end if;

  select * into v_cliente from public.clientes where id = p_cliente_id;
  if not found then
    raise exception 'Cliente não encontrado.';
  end if;

  if coalesce(trim(v_cliente.nome), '') = ''
    or length(regexp_replace(coalesce(v_cliente.cpf_cnpj, ''), '[^0-9]', '', 'g')) not in (11, 14) then
    raise exception 'Complete o nome e o CPF/CNPJ do cliente antes de ativar o benefício.';
  end if;

  -- O bloqueio impede duas ativações simultâneas para o mesmo veículo.
  select * into v_veiculo from public.veiculos
  where id = p_veiculo_id and cliente_id = p_cliente_id
  for update;
  if not found then
    raise exception 'O veículo não pertence a este cliente.';
  end if;

  if coalesce(trim(v_veiculo.placa), '') = '' then
    raise exception 'Informe a placa do veículo antes de ativar o benefício.';
  end if;

  if exists (
    select 1 from public.beneficio_contratos_saldo
    where veiculo_id = p_veiculo_id and situacao = 'ativo'
  ) then
    raise exception 'Este veículo já possui um benefício ativo.';
  end if;

  insert into public.beneficio_contratos (
    cliente_id, veiculo_id, beneficiario_nome, beneficiario_documento,
    beneficiario_telefone, veiculo_descricao, veiculo_placa,
    data_servico, assinado_em, valido_ate, ativado_por
  ) values (
    p_cliente_id, p_veiculo_id, trim(v_cliente.nome), trim(v_cliente.cpf_cnpj),
    nullif(trim(v_cliente.telefone), ''),
    concat_ws(' ', nullif(trim(v_veiculo.marca), ''), nullif(trim(v_veiculo.modelo), ''),
      nullif(trim(v_veiculo.ano), '')),
    upper(trim(v_veiculo.placa)),
    v_data, v_hoje, (v_hoje + interval '12 months')::date, auth.uid()
  ) returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.cancelar_beneficio(p_contrato_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.beneficio_papel_atual() is distinct from 'admin' then
    raise exception 'Somente o administrador pode cancelar um benefício.' using errcode = '42501';
  end if;

  if coalesce(trim(p_motivo), '') = '' then
    raise exception 'Informe o motivo do cancelamento.';
  end if;

  update public.beneficio_contratos
  set cancelado_em = now(), cancelado_por = auth.uid(), cancelamento_motivo = trim(p_motivo)
  where id = p_contrato_id and cancelado_em is null;

  if not found then
    raise exception 'Benefício não encontrado ou já cancelado.';
  end if;
end;
$$;

revoke all on function public.beneficio_papel_atual() from public, anon;
revoke all on function public.ativar_beneficio(uuid, uuid, date) from public, anon;
revoke all on function public.cancelar_beneficio(uuid, text) from public, anon;
grant execute on function public.beneficio_papel_atual() to authenticated;
grant execute on function public.ativar_beneficio(uuid, uuid, date) to authenticated;
grant execute on function public.cancelar_beneficio(uuid, text) to authenticated;

commit;
