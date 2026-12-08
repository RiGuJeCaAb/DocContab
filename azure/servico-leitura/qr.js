'use strict';
// Interpretação da mensagem do código QR das faturas portuguesas (Portaria n.º 195/2020 e especificações técnicas
// da AT, versão 1.1 de outubro de 2020): campos «código:valor» separados por «*», datas AAAAMMDD, valores em euros
// com ponto decimal e duas casas.

const TIPOS = ['FT', 'FS', 'FR', 'NC', 'ND', 'RC', 'RG'];

function partir(mensagem) {
  const campos = {};
  for (const parte of String(mensagem).split('*')) {
    const i = parte.indexOf(':');
    if (i <= 0) continue;
    campos[parte.slice(0, i).trim().toUpperCase()] = parte.slice(i + 1).trim();
  }
  return campos;
}

const numero = (v) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

function data(v) {
  if (!/^\d{8}$/.test(v || '')) return null;
  return `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
}

// Devolve null quando o texto não é uma mensagem da AT (faltam A, D, F e H, ou o NIF do emitente não tem 9 dígitos).
function interpretar(mensagem) {
  const c = partir(mensagem);
  if (!c.A || !c.D || !c.F || !c.H || !/^\d{9}$/.test(c.A)) return null;
  const atcud = c.H === '0' ? null : c.H;
  return {
    nifEmitente: c.A,
    nifAdquirente: c.B || null,
    paisAdquirente: c.C || null,
    tipoDocumento: c.D.toUpperCase(),
    tipoConhecido: TIPOS.includes(c.D.toUpperCase()),
    estadoDocumento: c.E || null,
    dataDocumento: data(c.F),
    identificador: c.G || null,
    atcud,
    espacoFiscal: c.I1 || null,
    baseIsenta: numero(c.I2),
    baseReduzida: numero(c.I3),
    ivaReduzida: numero(c.I4),
    baseIntermedia: numero(c.I5),
    ivaIntermedia: numero(c.I6),
    baseNormal: numero(c.I7),
    ivaNormal: numero(c.I8),
    naoSujeito: numero(c.L),
    impostoSelo: numero(c.M),
    totalImpostos: numero(c.N),
    total: numero(c.O),
    retencao: numero(c.P),
    certificado: c.R || null,
  };
}

// ATCUD no texto impresso: «ATCUD:» seguido do código de validação da série (8 ou mais carateres) e do número
// sequencial. O valor «0» (documentos sem código de série comunicado) conta como sem ATCUD.
function atcudNoTexto(texto) {
  const m = String(texto).replace(/\s+/g, ' ').match(/ATCUD\s*[:：]?\s*([A-Z0-9]{8,}-\d+)/i);
  return m ? m[1].toUpperCase() : null;
}

module.exports = { interpretar, atcudNoTexto, partir };
