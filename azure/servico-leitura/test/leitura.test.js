'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const qr = require('../qr');
const { ler } = require('../leitura');

const F = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n));
const MSG = 'A:999999991*B:999999990*C:PT*D:FT*E:N*F:20261125*G:FT A/1102*H:JFM3K7PQ-1102*I1:PT*I7:100.00*I8:23.00*N:23.00*O:123.00*Q:ABCD*R:9999';

test('interpreta a mensagem do código QR da AT', () => {
  const d = qr.interpretar(MSG);
  assert.equal(d.nifEmitente, '999999991');
  assert.equal(d.nifAdquirente, '999999990');
  assert.equal(d.tipoDocumento, 'FT');
  assert.equal(d.dataDocumento, '2026-11-25');
  assert.equal(d.atcud, 'JFM3K7PQ-1102');
  assert.equal(d.baseNormal, 100);
  assert.equal(d.ivaNormal, 23);
  assert.equal(d.totalImpostos, 23);
  assert.equal(d.total, 123);
  assert.equal(d.certificado, '9999');
});

test('recusa texto que não é uma mensagem da AT', () => {
  assert.equal(qr.interpretar('https://example.com'), null);
  assert.equal(qr.interpretar('A:12*D:FT*F:20261125*H:X-1'), null);
});

test('ATCUD «0» conta como sem ATCUD', () => {
  assert.equal(qr.interpretar(MSG.replace('H:JFM3K7PQ-1102', 'H:0')).atcud, null);
});

test('encontra o ATCUD no texto impresso', () => {
  assert.equal(qr.atcudNoTexto('Total 123,00  ATCUD: jfm3k7pq-1102  Processado por'), 'JFM3K7PQ-1102');
  assert.equal(qr.atcudNoTexto('ATCUD:0'), null);
  assert.equal(qr.atcudNoTexto('sem código'), null);
});

for (const [ficheiro, tipo, metodo] of [
  ['fatura.png', 'png', 'qr'],
  ['fotografia.jpg', 'jpeg', 'qr'],
  ['pdf_qr_imagem.pdf', 'pdf', 'qr'],
  ['digitalizacao.pdf', 'pdf', 'qr'],
  ['pdf_qr_vetor.pdf', 'pdf', 'texto'],
]) {
  test(`lê ${ficheiro} (${metodo})`, async () => {
    const b = F(ficheiro);
    const r = await ler(b);
    assert.equal(r.tipoFicheiro, tipo);
    assert.equal(r.metodo, metodo);
    assert.equal(r.atcud, 'JFM3K7PQ-1102');
    assert.equal(r.sha256, crypto.createHash('sha256').update(b).digest('hex'));
    assert.equal(r.tamanho, b.length);
    if (metodo === 'qr') assert.equal(r.dados.total, 123);
  });
}

test('um código QR que não é de fatura dá um aviso e nenhum dado', async () => {
  const r = await ler(F('qr_outro.png'));
  assert.equal(r.metodo, 'nenhum');
  assert.equal(r.dados, null);
  assert.match(r.avisos[0], /não é o código QR de uma fatura/);
});

test('formato desconhecido: só o hash e o aviso', async () => {
  const r = await ler(Buffer.from('texto simples, não é um documento'));
  assert.equal(r.tipoFicheiro, 'outro');
  assert.equal(r.metodo, 'nenhum');
  assert.equal(r.sha256.length, 64);
  assert.ok(r.avisos.length);
});
