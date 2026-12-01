import { formatBenefitDate, formatDocument, type BenefitContract, type BenefitUse } from '../domain/benefit.ts'

export type BenefitCopies = 1 | 2

// Textos assinados não devem ser editados: para mudar cláusulas, crie uma nova
// versão e altere o padrão de beneficio_contratos.texto_versao.
const CONTRACT_TEXTS: Record<string, string> = {
  v1: `
    <h2>CLÁUSULA 1 - OBJETO</h2>
    <p>Ao realizar o serviço completo de suspensão e alinhamento na ZP Auto Center, o BENEFICIÁRIO faz jus a 4 (quatro) serviços de alinhamento gratuitos, válidos por 12 meses a partir da data de assinatura deste contrato.</p>
    <h2>CLÁUSULA 2 - UTILIZAÇÃO</h2>
    <p>Os 4 alinhamentos poderão ser utilizados no período de 12 meses, sendo recomendado o intervalo mínimo de 3 meses entre cada utilização.</p>
    <p>O benefício é pessoal e intransferível, válido exclusivamente para o veículo identificado neste contrato. Para usufruir de cada alinhamento gratuito, o BENEFICIÁRIO deverá apresentar este documento. Sem a apresentação, o benefício não será concedido.</p>
    <p>O benefício não inclui cambagem, balanceamento, troca de peças ou mão de obra adicional, referindo-se exclusivamente ao serviço de alinhamento.</p>
    <h2>CLÁUSULA 3 - VALIDADE E EXTINÇÃO</h2>
    <p>O prazo de validade é de 12 meses contados da data de assinatura. Após o término do prazo, os alinhamentos não utilizados serão considerados vencidos e extintos, sem direito a reembolso ou prorrogação.</p>
    <h2>CLÁUSULA 4 - CONTROLE DE UTILIZAÇÃO</h2>`,
}

function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function field(label: string, value: string | null, className = '') {
  return `<div class="field ${className}"><strong>${label}</strong><div class="box">${escapeHtml(value)}</div></div>`
}

export function buildBenefitContractHtml(
  contract: BenefitContract,
  uses: BenefitUse[],
  copies: BenefitCopies,
  logoUrl: string,
) {
  const text = CONTRACT_TEXTS[contract.texto_versao]
  if (!text) throw new Error('Versão do contrato desconhecida. Atualize o sistema e tente novamente.')

  const rows = Array.from({ length: contract.usos_total }, (_, index) => {
    const use = uses[index]
    return `<div class="use"><span>${index + 1}º</span><div class="box">${use ? formatBenefitDate(use.utilizado_em) : ''}</div><div class="box"></div><div class="box"></div></div>`
  }).join('')

  const page = `<main class="sheet">
    <img class="watermark" src="${escapeHtml(logoUrl)}" alt="">
    <div class="content">
      <p class="company">ZP AUTO CENTER E SERVICO LTDA</p>
      <h1>CONTRATO DE BENEFÍCIO</h1>
      <p class="company">1 ANO DE ALINHAMENTO GRÁTIS</p>
      <p class="party"><strong>CONTRATANTE: ZP AUTO CENTER E SERVICO LTDA | CNPJ: 66.661.649/0001-61</strong><br>Rua Licínio Bastos, 457 - Boa Vista, São Mateus/ES</p>
      <div class="fields">
        ${field('Beneficiário', contract.beneficiario_nome, 'full')}
        ${field('CPF', formatDocument(contract.beneficiario_documento), 'left')}
        ${field('Telefone', contract.beneficiario_telefone, 'right')}
        ${field('Veículo', contract.veiculo_descricao, 'left')}
        ${field('Placa', contract.veiculo_placa, 'plate')}
        ${field('Data do serviço', formatBenefitDate(contract.data_servico), 'date')}
      </div>
      ${text}
      <div class="use head"><strong>Nº</strong><strong>Data de utilização</strong><strong>Assinatura do cliente</strong><strong>Assinatura responsável ZP</strong></div>
      ${rows}
      <div class="place">São Mateus/ES, <div class="box">${formatBenefitDate(contract.assinado_em)}</div></div>
      <div class="signatures"><span>ZP Auto Center - representante responsável</span><span>Assinatura do beneficiário</span></div>
    </div>
  </main>`

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Contrato de Benefício ${contract.numero}</title><style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #1c1c1c; font: 10pt/1.35 Arial, Helvetica, sans-serif; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .sheet { position: relative; width: 210mm; height: 296mm; padding: 9mm 14.5mm; overflow: hidden; margin: 0 auto; }
  .sheet + .sheet { break-before: page; page-break-before: always; }
  .watermark { position: absolute; left: 50%; top: 150mm; width: 80mm; transform: translate(-50%, -50%); opacity: .1; }
  .content { position: relative; }
  h1 { margin: 0; font-size: 21pt; line-height: 1.15; }
  h2 { margin: 3mm 0 1mm; color: #951b18; font-size: 10.5pt; }
  p { margin: 0 0 1.8mm; }
  .company { margin: 0; color: #951b18; font-size: 13pt; font-weight: 700; }
  .party { margin-top: 2mm; font-size: 9.5pt; line-height: 1.5; }
  .fields { display: grid; grid-template-columns: 89mm 40mm 1fr; gap: 2mm 4mm; }
  .full { grid-column: 1 / -1; } .right { grid-column: 2 / -1; }
  .field strong { font-size: 9pt; }
  .box { height: 7mm; border: 1px solid #aaa; padding: 0 2mm; line-height: 6.6mm; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .use { display: grid; grid-template-columns: 8mm 41mm 61mm 1fr; gap: 4mm; align-items: center; margin-top: 1.7mm; }
  .place { display: flex; align-items: center; gap: 5mm; margin-top: 5mm; } .place .box { width: 65mm; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 12mm; margin-top: 15mm; font-size: 9pt; }
  .signatures span { border-top: 1px solid #555; padding-top: 2mm; }
</style></head><body>${page.repeat(copies)}</body></html>`
}

/** Retorna false quando o navegador bloqueia a janela de impressão. */
export function printBenefitContract(contract: BenefitContract, uses: BenefitUse[], copies: BenefitCopies) {
  const html = buildBenefitContractHtml(contract, uses, copies, `${window.location.origin}/icon.jpg`)
  const printWindow = window.open('', '_blank', 'width=900,height=1200')
  if (!printWindow) return false

  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
  printWindow.focus()

  const waiting = Array.from(printWindow.document.images)
    .filter((image) => !image.complete)
    .map((image) => new Promise<void>((resolve) => {
      image.onload = () => resolve()
      image.onerror = () => resolve()
    }))
  void Promise.all(waiting).then(() => printWindow.print())
  return true
}
