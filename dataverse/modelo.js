// DocContab · modelo de dados (incremento 1): editor dcont, solução DocContab e as sete tabelas.
// Especificação em dataverse/schema.md. Correr num separador aberto em https://org0f43a370.crm4.dynamics.com
// (sessão do utilizador). Idempotente: o que já existe é saltado, por isso pode ser corrido outra vez.
const API = '/api/data/v9.2/';
const SOL = 'DocContab';
const H = { 'Content-Type': 'application/json; charset=utf-8', 'OData-MaxVersion': '4.0', 'OData-Version': '4.0', Accept: 'application/json', 'MSCRM.SolutionUniqueName': SOL };
const log = [];
const T = 612730000; // prefixo de opções do editor DocContab (61273)
const PT = 2070;     // português (Portugal)
const lbl = (t) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.Label', LocalizedLabels: [{ '@odata.type': 'Microsoft.Dynamics.CRM.LocalizedLabel', Label: t, LanguageCode: PT }] });
const req = (n) => ({ Value: n ? 'ApplicationRequired' : 'None', CanBeChanged: true, ManagedPropertyLogicalName: 'canmodifyrequirementlevelsettings' });
async function chamar(metodo, p, b, h = H) {
  const r = await fetch(API + p, { method: metodo, headers: h, body: b ? JSON.stringify(b) : undefined });
  const t = await r.text();
  if (!r.ok) throw new Error(metodo + ' ' + p + ' ' + r.status + ' ' + t.slice(0, 600));
  return t ? JSON.parse(t) : {};
}
const ler = (p) => fetch(API + p, { headers: { Accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null));
const existe = (p) => fetch(API + p, { headers: { Accept: 'application/json' } }).then((r) => r.ok);

// 0 · Editor e solução (sem o cabeçalho da solução, que ainda não existe)
const HSemSol = { ...H }; delete HSemSol['MSCRM.SolutionUniqueName'];
let editor = (await ler("publishers?$select=publisherid,customizationprefix&$filter=uniquename eq 'doccontab'"))?.value?.[0];
if (!editor) {
  const prefixoUsado = (await ler("publishers?$select=uniquename&$filter=customizationprefix eq 'dcont'"))?.value?.[0];
  if (prefixoUsado) throw new Error('O prefixo dcont já pertence ao editor ' + prefixoUsado.uniquename);
  await chamar('POST', 'publishers', {
    uniquename: 'doccontab', friendlyname: 'DocContab (RGJCA)', customizationprefix: 'dcont', customizationoptionvalueprefix: 61273,
    description: 'Editor do trabalho final da DAC 2026/27 (gestão de documentos contabilísticos), separado do editor DAC CC MB das fichas.',
  }, HSemSol);
  editor = (await ler("publishers?$select=publisherid,customizationprefix&$filter=uniquename eq 'doccontab'")).value[0];
  log.push('editor doccontab (dcont) criado');
}
if (!(await ler(`solutions?$select=solutionid&$filter=uniquename eq '${SOL}'`))?.value?.length) {
  await chamar('POST', 'solutions', {
    uniquename: SOL, friendlyname: 'DocContab · Trabalho Final DAC', version: '1.0.0.0',
    description: 'Gestão de documentos contabilísticos de um gabinete de contabilidade (trabalho final da DAC, CTeSP Computação Cloud, ESTGL-IPV, 2026/27).',
    'publisherid@odata.bind': `/publishers(${editor.publisherid})`,
  }, HSemSol);
  log.push('solução DocContab criada');
}

// Colunas (AttributeMetadata). secured = segurança ao nível da coluna (hash, sal, testemunhos).
const texto = (nome, mostra, max, o = {}) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.StringAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(o.desc || mostra), RequiredLevel: req(o.obrig), MaxLength: max, FormatName: { Value: o.formato || 'Text' }, IsSecured: !!o.secured });
const memo = (nome, mostra, max, o = {}) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.MemoAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(o.desc || mostra), RequiredLevel: req(o.obrig), MaxLength: max, Format: 'TextArea' });
const inteiro = (nome, mostra, o = {}) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.IntegerAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(o.desc || mostra), RequiredLevel: req(o.obrig), MinValue: o.min ?? 0, MaxValue: o.max ?? 2147483647, Format: 'None' });
const decimal = (nome, mostra, desc) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.DecimalAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(desc || mostra), RequiredLevel: req(false), Precision: 2, MinValue: -100000000000, MaxValue: 100000000000 });
const dataHora = (nome, mostra, desc) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.DateTimeAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(desc || mostra), RequiredLevel: req(false), Format: 'DateAndTime', DateTimeBehavior: { Value: 'UserLocal' } });
const soData = (nome, mostra, desc) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.DateTimeAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(desc || mostra), RequiredLevel: req(false), Format: 'DateOnly', DateTimeBehavior: { Value: 'DateOnly' } });
const simNao = (nome, mostra, def, desc) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.BooleanAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(desc || mostra), RequiredLevel: req(false), DefaultValue: def, OptionSet: { TrueOption: { Value: 1, Label: lbl('Sim') }, FalseOption: { Value: 0, Label: lbl('Não') } } });
const escolha = (nome, mostra, opcoes, o = {}) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.PicklistAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(o.desc || mostra), RequiredLevel: req(o.obrig), DefaultFormValue: o.def ?? -1, OptionSet: { '@odata.type': 'Microsoft.Dynamics.CRM.OptionSetMetadata', IsGlobal: false, OptionSetType: 'Picklist', Options: opcoes.map((t, i) => ({ Value: T + i, Label: lbl(t) })) } });

// 1 · Tabelas, com a coluna de nome principal
async function tabela(schema, mostra, plural, desc, principal) {
  const ln = schema.toLowerCase();
  if (await existe(`EntityDefinitions(LogicalName='${ln}')`)) { log.push('existe ' + ln); return; }
  await chamar('POST', 'EntityDefinitions', {
    '@odata.type': 'Microsoft.Dynamics.CRM.EntityMetadata', SchemaName: schema,
    DisplayName: lbl(mostra), DisplayCollectionName: lbl(plural), Description: lbl(desc),
    OwnershipType: 'UserOwned', HasActivities: false, HasNotes: false, IsActivity: false,
    PrimaryNameAttribute: principal.SchemaName.toLowerCase(),
    Attributes: [{ ...principal, IsPrimaryName: true }],
  });
  log.push('tabela ' + ln);
}
const auto = (nome, mostra, formato, desc) => ({ ...texto(nome, mostra, 40, { desc }), AutoNumberFormat: formato });

await tabela('dcont_Utilizador', 'Utilizador', 'Utilizadores', 'Utilizadores do DocContab com autenticação própria. A palavra-passe nunca é guardada: só o hash PBKDF2 e o sal.', texto('dcont_Nome', 'Nome', 100, { obrig: true }));
await tabela('dcont_Entidade', 'Entidade', 'Entidades', 'Empresas clientes do gabinete de contabilidade.', texto('dcont_Nome', 'Nome', 160, { obrig: true, desc: 'Denominação da empresa' }));
await tabela('dcont_Periodo', 'Período', 'Períodos', 'Períodos contabilísticos mensais. O período decide a pasta do mês, não a data do documento.', texto('dcont_Nome', 'Nome', 20, { obrig: true, desc: 'Ano e mês, por exemplo 2026-12' }));
await tabela('dcont_Documento', 'Documento', 'Documentos', 'Documentos contabilísticos submetidos. O Dataverse é a fonte de verdade do estado, a pasta SharePoint é o seu reflexo.', auto('dcont_Referencia', 'Referência', 'DOC-{SEQNUM:6}', 'Identificador interno, usado no nome do ficheiro quando não há ATCUD'));
await tabela('dcont_DadosFiscais', 'Dados fiscais', 'Dados fiscais', 'Valores fiscais de um documento (relação de um para um, garantida pela chave alternativa sobre o Documento).', texto('dcont_Nome', 'Nome', 40, { desc: 'Referência do documento' }));
await tabela('dcont_Excecao', 'Exceção', 'Exceções', 'Exceções da validação, com níveis N1 a N3 e prazos herdados dos níveis de serviço do SGEP.', auto('dcont_Referencia', 'Referência', 'EXC-{SEQNUM:5}'));
await tabela('dcont_LogAtividade', 'Registo de atividade', 'Registos de atividade', 'Rasto de auditoria escrito pelos fluxos.', auto('dcont_Referencia', 'Referência', 'LOG-{SEQNUM:7}'));

// 2 · Colunas
const colunas = {
  dcont_utilizador: [
    texto('dcont_Email', 'Email', 100, { obrig: true, formato: 'Email', desc: 'Email de entrada, único, gravado em minúsculas' }),
    escolha('dcont_Perfil', 'Perfil', ['Cliente', 'Funcionário', 'Administrador'], { obrig: true, def: T, desc: 'Cliente submete e acompanha. Funcionário valida e regista exceções. Administrador aprova contas, gere utilizadores e fecha períodos.' }),
    escolha('dcont_EstadoConta', 'Estado da conta', ['Pendente', 'Ativa', 'Recusada', 'Inativa'], { obrig: true, def: T, desc: 'As contas novas ficam pendentes até o administrador as aprovar' }),
    dataHora('dcont_DataAprovacao', 'Data de aprovação'),
    texto('dcont_PasswordHash', 'Hash da palavra-passe', 100, { secured: true, desc: 'PBKDF2-HMAC-SHA256 em Base64, calculado pelo serviço de hash' }),
    texto('dcont_PasswordSalt', 'Sal da palavra-passe', 100, { secured: true, desc: 'Sal aleatório de 16 bytes em Base64' }),
    inteiro('dcont_Iteracoes', 'Iterações', { max: 10000000, desc: 'Iterações PBKDF2 usadas neste hash' }),
    texto('dcont_Algoritmo', 'Algoritmo', 30),
    inteiro('dcont_TentativasFalhadas', 'Tentativas falhadas', { max: 100, desc: 'Entradas falhadas seguidas (5 bloqueiam 15 minutos). Uma falha do serviço não conta.' }),
    dataHora('dcont_BloqueadoAte', 'Bloqueado até'),
    texto('dcont_SessaoToken', 'Testemunho de sessão', 64, { secured: true, desc: 'Gerado pelo fluxo de entrada, válido 8 horas' }),
    dataHora('dcont_SessaoExpira', 'Sessão expira'),
    texto('dcont_RecuperacaoHash', 'Hash do código de recuperação', 100, { secured: true }),
    dataHora('dcont_RecuperacaoExpira', 'Código de recuperação expira'),
    dataHora('dcont_UltimoAcesso', 'Último acesso'),
  ],
  dcont_entidade: [
    texto('dcont_NIF', 'NIF', 9, { obrig: true, desc: 'Número de identificação fiscal (único)' }),
    texto('dcont_Email', 'Email', 100, { formato: 'Email' }),
    texto('dcont_Telefone', 'Telefone', 20, { formato: 'Phone' }),
    simNao('dcont_Ativa', 'Ativa', true),
    texto('dcont_CaminhoPasta', 'Caminho da pasta', 400, { desc: 'Pasta raiz do cliente na biblioteca (NIF - Nome)' }),
    texto('dcont_IdPasta', 'Identificador da pasta', 200),
  ],
  dcont_periodo: [
    inteiro('dcont_Ano', 'Ano', { obrig: true, min: 2000, max: 2100 }),
    inteiro('dcont_Mes', 'Mês', { obrig: true, min: 1, max: 12 }),
    soData('dcont_DataLimite', 'Data limite de entrega', 'Até quando os clientes entregam os documentos do período'),
    escolha('dcont_Estado', 'Estado', ['Aberto', 'Em fecho', 'Fechado'], { obrig: true, def: T }),
    dataHora('dcont_DataFecho', 'Data de fecho'),
  ],
  dcont_documento: [
    escolha('dcont_TipoDocumento', 'Tipo de documento', ['FT · Fatura', 'FS · Fatura simplificada', 'FR · Fatura-recibo', 'NC · Nota de crédito', 'ND · Nota de débito', 'RC · Recibo', 'OU · Outro'], { obrig: true, def: T, desc: 'Código da AT. A pasta SEM-ATCUD decide-se pelo ATCUD vazio, não pelo tipo.' }),
    escolha('dcont_Natureza', 'Natureza', ['Compra', 'Venda', 'Por determinar'], { def: T + 2, desc: 'Compra ou venda do cliente, pela comparação do NIF da entidade com o do emitente e o do adquirente' }),
    texto('dcont_ATCUD', 'ATCUD', 100, { desc: 'Código de validação da série seguido do número sequencial do documento (Portaria n.º 195/2020)' }),
    texto('dcont_NifEmitente', 'NIF do emitente', 20),
    texto('dcont_NifAdquirente', 'NIF do adquirente', 20),
    soData('dcont_DataDocumento', 'Data do documento'),
    escolha('dcont_Estado', 'Estado', ['Recebido', 'Em validação', 'Validado', 'Arquivado', 'Exceção'], { obrig: true, def: T, desc: 'Fonte de verdade do estado. As pastas 1 Recebido, 2 Em validação, 3 Validado, 4 Arquivado e Exceção são o seu reflexo.' }),
    escolha('dcont_Origem', 'Origem dos dados', ['Por ler', 'Código QR (telemóvel)', 'Código QR (ficheiro)', 'Texto do ficheiro', 'Completado pelo funcionário'], { def: T, desc: 'De onde vieram os dados fiscais. O cliente nunca os escreve: são lidos pela app ou pelo serviço de leitura e validados pelo funcionário.' }),
    texto('dcont_NomeFicheiro', 'Nome do ficheiro', 255),
    texto('dcont_Extensao', 'Extensão', 10, { desc: 'Preenchida pelo fluxo de envio' }),
    inteiro('dcont_TamanhoBytes', 'Tamanho (bytes)'),
    texto('dcont_HashSha256', 'Hash SHA-256', 64, { desc: 'Hash do conteúdo do ficheiro' }),
    texto('dcont_CaminhoSharePoint', 'Caminho no SharePoint', 1000, { desc: 'Devolvido pelo último movimento, nunca calculado à mão' }),
    texto('dcont_IdSharePoint', 'Identificador no SharePoint', 200),
    inteiro('dcont_IdItemSharePoint', 'ID do item no SharePoint', { desc: 'ID do item na biblioteca, que não muda quando o ficheiro é renomeado ou movido. É por ele que o fluxo de movimento encontra o ficheiro.' }),
    escolha('dcont_Sincronizacao', 'Sincronização da pasta', ['Sincronizado', 'Pendente', 'Falhou'], { def: T + 1, desc: 'Estado do movimento do ficheiro para a pasta do estado atual' }),
    memo('dcont_ErroMovimento', 'Erro do movimento', 4000),
    dataHora('dcont_DataValidacao', 'Data de validação'),
    dataHora('dcont_DataArquivo', 'Data de arquivo'),
    memo('dcont_Observacoes', 'Observações', 4000),
  ],
  dcont_dadosfiscais: [
    texto('dcont_EspacoFiscal', 'Espaço fiscal', 10, { desc: 'PT, PT-AC, PT-MA ou o código do país' }),
    decimal('dcont_BaseTributavel', 'Base tributável'),
    decimal('dcont_TotalIva', 'Total de IVA'),
    decimal('dcont_Retencao', 'Retenção na fonte'),
    decimal('dcont_Total', 'Total do documento'),
    memo('dcont_CodigoQR', 'Texto do código QR', 2000, { desc: 'Texto completo lido do código QR, guardado para auditoria' }),
  ],
  dcont_excecao: [
    escolha('dcont_Nivel', 'Nível', ['N1 · Formato', 'N2 · Dados', 'N3 · Suspeita'], { obrig: true, def: T, desc: 'Prazos: 1 dia útil para N2, 24 horas para N3' }),
    memo('dcont_Motivo', 'Motivo', 4000, { obrig: true }),
    escolha('dcont_Estado', 'Estado', ['Aberta', 'Em tratamento', 'Resolvida'], { obrig: true, def: T }),
    dataHora('dcont_Prazo', 'Prazo', 'Calculado pelo fluxo a partir do nível'),
    memo('dcont_Resolucao', 'Resolução', 4000),
    dataHora('dcont_DataResolucao', 'Data de resolução'),
  ],
  dcont_logatividade: [
    escolha('dcont_Tipo', 'Tipo', ['Entrada', 'Entrada falhada', 'Registo de conta', 'Aprovação de conta', 'Submissão', 'Mudança de estado', 'Movimento de ficheiro', 'Exceção', 'Fecho de período', 'Descarga', 'Outro'], { obrig: true, def: T + 10 }),
    escolha('dcont_Resultado', 'Resultado', ['Sucesso', 'Falha'], { def: T }),
    memo('dcont_Detalhe', 'Detalhe', 4000),
    texto('dcont_IdExecucao', 'Identificador da execução', 100, { desc: 'workflow()?[\'run\']?[\'name\'] do fluxo que escreveu a linha' }),
    simNao('dcont_Reprocessado', 'Reprocessado', false, 'Movimento falhado já tratado'),
  ],
};
for (const [ent, lista] of Object.entries(colunas)) {
  const E = `EntityDefinitions(LogicalName='${ent}')`;
  for (const c of lista) {
    const ln = c.SchemaName.toLowerCase();
    if (await existe(`${E}/Attributes(LogicalName='${ln}')`)) { log.push('existe ' + ent + '.' + ln); continue; }
    await chamar('POST', `${E}/Attributes`, c);
    log.push('coluna ' + ent + '.' + ln);
  }
}

// 3 · Pesquisas (relações 1:N). eliminar: RemoveLink (tira a ligação), Restrict (impede) ou Cascade (elimina também)
async function pesquisa(relacao, entidade, nome, mostra, referenciada, o = {}) {
  if (await existe(`RelationshipDefinitions(SchemaName='${relacao}')`)) { log.push('existe ' + relacao); return; }
  await chamar('POST', 'RelationshipDefinitions', {
    '@odata.type': 'Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata', SchemaName: relacao,
    ReferencedEntity: referenciada, ReferencingEntity: entidade,
    CascadeConfiguration: { Assign: 'NoCascade', Delete: o.eliminar || 'RemoveLink', Merge: 'NoCascade', Reparent: 'NoCascade', Share: 'NoCascade', Unshare: 'NoCascade' },
    Lookup: { '@odata.type': 'Microsoft.Dynamics.CRM.LookupAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(o.desc || mostra), RequiredLevel: req(o.obrig) },
  });
  log.push('pesquisa ' + entidade + '.' + nome.toLowerCase());
}
await pesquisa('dcont_Entidade_Utilizador', 'dcont_utilizador', 'dcont_Entidade', 'Entidade', 'dcont_entidade', { desc: 'Empresa de um utilizador com o perfil Cliente' });
await pesquisa('dcont_Utilizador_Utilizador_Aprovacao', 'dcont_utilizador', 'dcont_AprovadoPor', 'Aprovado por', 'dcont_utilizador', { desc: 'Administrador que aprovou a conta' });
await pesquisa('dcont_Utilizador_Periodo_Fecho', 'dcont_periodo', 'dcont_FechadoPor', 'Fechado por', 'dcont_utilizador');
await pesquisa('dcont_Entidade_Documento', 'dcont_documento', 'dcont_Entidade', 'Entidade', 'dcont_entidade', { obrig: true, eliminar: 'Restrict' });
await pesquisa('dcont_Periodo_Documento', 'dcont_documento', 'dcont_Periodo', 'Período', 'dcont_periodo', { eliminar: 'Restrict' });
await pesquisa('dcont_Utilizador_Documento_Submissao', 'dcont_documento', 'dcont_SubmetidoPor', 'Submetido por', 'dcont_utilizador');
await pesquisa('dcont_Utilizador_Documento_Validacao', 'dcont_documento', 'dcont_ValidadoPor', 'Validado por', 'dcont_utilizador');
await pesquisa('dcont_Documento_DadosFiscais', 'dcont_dadosfiscais', 'dcont_Documento', 'Documento', 'dcont_documento', { obrig: true, eliminar: 'Cascade' });
await pesquisa('dcont_Documento_Excecao', 'dcont_excecao', 'dcont_Documento', 'Documento', 'dcont_documento', { obrig: true, eliminar: 'Cascade' });
await pesquisa('dcont_Utilizador_Excecao_Registo', 'dcont_excecao', 'dcont_RegistadaPor', 'Registada por', 'dcont_utilizador');
await pesquisa('dcont_Utilizador_Excecao_Resolucao', 'dcont_excecao', 'dcont_ResolvidaPor', 'Resolvida por', 'dcont_utilizador');
await pesquisa('dcont_Utilizador_LogAtividade', 'dcont_logatividade', 'dcont_Utilizador', 'Utilizador', 'dcont_utilizador');
await pesquisa('dcont_Documento_LogAtividade', 'dcont_logatividade', 'dcont_Documento', 'Documento', 'dcont_documento');
await pesquisa('dcont_Entidade_LogAtividade', 'dcont_logatividade', 'dcont_Entidade', 'Entidade', 'dcont_entidade');

// 4 · Chaves alternativas (o índice é criado em segundo plano: ver EntityKeyIndexStatus)
async function chave(ent, nome, mostra, atributos) {
  const E = `EntityDefinitions(LogicalName='${ent}')`;
  if (await existe(`${E}/Keys(LogicalName='${nome}')`)) { log.push('existe ' + nome); return; }
  await chamar('POST', `${E}/Keys`, { SchemaName: nome, DisplayName: lbl(mostra), KeyAttributes: atributos });
  log.push('chave ' + nome);
}
await chave('dcont_utilizador', 'dcont_chave_utilizador_email', 'Email único', ['dcont_email']);
await chave('dcont_entidade', 'dcont_chave_entidade_nif', 'NIF único', ['dcont_nif']);
await chave('dcont_periodo', 'dcont_chave_periodo_anomes', 'Ano e mês únicos', ['dcont_ano', 'dcont_mes']);
await chave('dcont_documento', 'dcont_chave_documento_atcud', 'NIF do emitente e ATCUD únicos', ['dcont_nifemitente', 'dcont_atcud']);
await chave('dcont_dadosfiscais', 'dcont_chave_dadosfiscais_documento', 'Um registo por documento', ['dcont_documento']);

// 5 · Semente da numeração automática: sem ela o Dataverse começa em 1000 (DOC-001000). Só em tabelas ainda vazias,
// porque uma semente abaixo dos números já usados repetiria referências. Não chamar GetNextAutoNumberValue para confirmar:
// a 8/12/2026, logo a seguir à semente 1, devolveu 2.
for (const e of ['dcont_documento', 'dcont_excecao', 'dcont_logatividade']) {
  const set = (await ler(`EntityDefinitions(LogicalName='${e}')?$select=EntitySetName`)).EntitySetName;
  if ((await ler(`${set}?$select=dcont_referencia&$top=1`)).value.length) { log.push('semente mantida ' + e + ' (já tem registos)'); continue; }
  await chamar('POST', 'SetAutoNumberSeed', { EntityName: e, AttributeName: 'dcont_referencia', Value: 1 }, HSemSol);
  log.push('semente 1 ' + e);
}

// 6 · Publicar
const ents = Object.keys(colunas).map((e) => `<entity>${e}</entity>`).join('');
await chamar('POST', 'PublishXml', { ParameterXml: `<importexportxml><entities>${ents}</entities></importexportxml>` });
log.push('publicado');
log;
