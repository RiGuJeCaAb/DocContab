// DocContab · prova de conceito do envio de ficheiros (solução DocContabPoC, separada da DocContab).
// Correr num separador aberto em https://org0f43a370.crm4.dynamics.com. Idempotente: o que já existe é saltado
// e os fluxos são atualizados. Tudo o que é da prova fica na DocContabPoC, que se apaga no fim com a tabela de ensaio.
const API = '/api/data/v9.2/';
const POC = 'DocContabPoC';
const SITE = 'https://estgl.sharepoint.com/sites/DocContabRGJCA';
const BIBLIOTECA = 'e318e372-70dc-462e-939f-d0833c8c029b'; // biblioteca DocContab (/sites/DocContabRGJCA/DocContab)
const LIGACAO_DV = 'shared-commondataser-b4a77cc8-a523-4f0f-9049-c8a3ef85ac81'; // ligação Microsoft Dataverse do Ricardo
const T = 612730000;
const PT = 2070;
const cab = (sol) => ({ 'Content-Type': 'application/json; charset=utf-8', 'OData-MaxVersion': '4.0', 'OData-Version': '4.0', Accept: 'application/json', Prefer: 'return=representation', ...(sol ? { 'MSCRM.SolutionUniqueName': sol } : {}) });
const H = cab(POC);
const log = [];
const get = (u) => fetch(API + u, { headers: { Accept: 'application/json' } }).then((r) => r.json());
const existe = (u) => fetch(API + u, { headers: { Accept: 'application/json' } }).then((r) => r.ok);
async function chamar(metodo, p, b, h = H) {
  const r = await fetch(API + p, { method: metodo, headers: h, body: b ? JSON.stringify(b) : undefined });
  const t = await r.text();
  if (!r.ok) throw new Error(metodo + ' ' + p + ' ' + r.status + ' ' + t.slice(0, 600));
  return t ? JSON.parse(t) : {};
}
const lbl = (t) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.Label', LocalizedLabels: [{ '@odata.type': 'Microsoft.Dynamics.CRM.LocalizedLabel', Label: t, LanguageCode: PT }] });
const req = (n) => ({ Value: n ? 'ApplicationRequired' : 'None', CanBeChanged: true, ManagedPropertyLogicalName: 'canmodifyrequirementlevelsettings' });

// 0 · Solução da prova
const editor = (await get("publishers?$select=publisherid&$filter=uniquename eq 'doccontab'")).value[0];
if (!(await get(`solutions?$select=solutionid&$filter=uniquename eq '${POC}'`)).value.length) {
  await chamar('POST', 'solutions', {
    uniquename: POC, friendlyname: 'DocContab · Prova de conceito do envio de ficheiros', version: '1.0.0.0',
    description: 'Prova de conceito: biblioteca SharePoint com fluxos, coluna de ficheiro do Dataverse e movimento entre pastas de estado. Apaga-se no fim da prova.',
    'publisherid@odata.bind': `/publishers(${editor.publisherid})`,
  }, cab());
  log.push('solução DocContabPoC criada');
}

// 1 · Referências de ligação: ficam na DocContab (os fluxos definitivos usam-nas) e entram também na prova
const REFS = {
  sp: { nome: 'dcont_doccontabsharepoint', api: 'shared_sharepointonline' },
  dv: { nome: 'dcont_doccontabdataverse', mostra: 'DocContab · Dataverse', api: 'shared_commondataserviceforapps', ligacao: LIGACAO_DV, desc: 'Ligação ao Dataverse do ambiente da DAC2627, usada pelos fluxos do DocContab' },
  // Conector personalizado do serviço de leitura. A referência e a ligação (com a chave) foram criadas a 8/12/2026:
  // a ligação pelo Ricardo, a referência pela Web API apontada a essa ligação. Este script não as cria.
  lr: { nome: 'dcont_doccontabservicoleitura', api: 'shared_dcont-5Fdoccontab-2Dservicoleitura-5F8e4ce826bfe060bc' },
};
const idRef = async (nome) => (await get(`connectionreferences?$select=connectionreferenceid&$filter=connectionreferencelogicalname eq '${nome}'`)).value[0]?.connectionreferenceid;
if (!(await idRef(REFS.dv.nome))) {
  const r = REFS.dv;
  await chamar('POST', 'connectionreferences', { connectionreferencelogicalname: r.nome, connectionreferencedisplayname: r.mostra, connectorid: '/providers/Microsoft.PowerApps/apis/' + r.api, connectionid: r.ligacao, description: r.desc }, cab('DocContab'));
  log.push('referência ' + r.nome + ' criada na DocContab');
}
const solPoc = (await get(`solutions?$select=solutionid&$filter=uniquename eq '${POC}'`)).value[0].solutionid;
for (const r of Object.values(REFS)) {
  const id = await idRef(r.nome);
  const tipo = (await get(`solutioncomponents?$select=componenttype&$filter=objectid eq ${id}`)).value[0].componenttype;
  if ((await get(`solutioncomponents?$select=solutioncomponentid&$filter=objectid eq ${id} and _solutionid_value eq ${solPoc}`)).value.length) { log.push('na prova ' + r.nome); continue; }
  await chamar('POST', 'AddSolutionComponent', { ComponentId: id, ComponentType: tipo, SolutionUniqueName: POC, AddRequiredComponents: false, DoNotIncludeSubcomponents: false }, cab());
  log.push('juntada à prova ' + r.nome);
}

// 2 · Tabela de ensaio
const texto = (nome, mostra, max, desc) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.StringAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(desc || mostra), RequiredLevel: req(false), MaxLength: max, FormatName: { Value: 'Text' } });
const inteiro = (nome, mostra, desc) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.IntegerAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(desc || mostra), RequiredLevel: req(false), MinValue: 0, MaxValue: 2147483647, Format: 'None' });
const decimal = (nome, mostra, desc) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.DecimalAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(desc || mostra), RequiredLevel: req(false), MinValue: -100000000000, MaxValue: 100000000000, Precision: 2 });
const soData = (nome, mostra, desc) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.DateTimeAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(desc || mostra), RequiredLevel: req(false), Format: 'DateOnly', DateTimeBehavior: { Value: 'DateOnly' } });
const memo = (nome, mostra, max) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.MemoAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(mostra), RequiredLevel: req(false), MaxLength: max, Format: 'TextArea' });
const escolha = (nome, mostra, opcoes, def, desc) => ({ '@odata.type': 'Microsoft.Dynamics.CRM.PicklistAttributeMetadata', SchemaName: nome, DisplayName: lbl(mostra), Description: lbl(desc || mostra), RequiredLevel: req(false), DefaultFormValue: def, OptionSet: { '@odata.type': 'Microsoft.Dynamics.CRM.OptionSetMetadata', IsGlobal: false, OptionSetType: 'Picklist', Options: opcoes.map((t, i) => ({ Value: T + i, Label: lbl(t) })) } });
const E = "EntityDefinitions(LogicalName='dcont_provaficheiro')";
if (!(await existe(E))) {
  await chamar('POST', 'EntityDefinitions', {
    '@odata.type': 'Microsoft.Dynamics.CRM.EntityMetadata', SchemaName: 'dcont_ProvaFicheiro',
    DisplayName: lbl('Prova de ficheiro'), DisplayCollectionName: lbl('Provas de ficheiro'),
    Description: lbl('Tabela de ensaio da prova de conceito do envio de ficheiros. Não faz parte do modelo definitivo.'),
    OwnershipType: 'UserOwned', HasActivities: false, HasNotes: false, IsActivity: false, PrimaryNameAttribute: 'dcont_referencia',
    Attributes: [{ ...texto('dcont_Referencia', 'Referência', 40), AutoNumberFormat: 'PRV-{SEQNUM:4}', IsPrimaryName: true }],
  });
  log.push('tabela dcont_provaficheiro');
}
for (const c of [
  { '@odata.type': 'Microsoft.Dynamics.CRM.FileAttributeMetadata', SchemaName: 'dcont_Ficheiro', DisplayName: lbl('Ficheiro (Dataverse)'), Description: lbl('Coluna de ficheiro do Dataverse, para comparar com a biblioteca SharePoint'), RequiredLevel: req(false), MaxSizeInKB: 131072 },
  escolha('dcont_Armazenamento', 'Armazenamento', ['SharePoint', 'Dataverse', 'OneDrive'], T, 'Onde ficou o ficheiro deste ensaio'),
  escolha('dcont_Estado', 'Estado', ['Recebido', 'Em validação', 'Validado', 'Arquivado', 'Exceção'], T, 'Mudar o estado move o ficheiro para a pasta do estado (fluxo DocContabPoC_Mover)'),
  texto('dcont_PastaBase', 'Pasta base', 400, 'Caminho dentro da biblioteca, sem a pasta de estado'),
  texto('dcont_NomeFicheiro', 'Nome do ficheiro', 255),
  texto('dcont_Extensao', 'Extensão', 10),
  inteiro('dcont_TamanhoBytes', 'Tamanho (bytes)'),
  texto('dcont_CaminhoSharePoint', 'Caminho no SharePoint', 1000),
  texto('dcont_IdSharePoint', 'Identificador no SharePoint', 400),
  inteiro('dcont_ItemIdSharePoint', 'ID do item no SharePoint'),
  escolha('dcont_Sincronizacao', 'Sincronização da pasta', ['Sincronizado', 'Pendente', 'Falhou'], T + 1),
  memo('dcont_ErroMovimento', 'Erro do movimento', 4000),
  // Leitura automática pelo serviço de leitura (acrescentado a 8/12/2026)
  texto('dcont_HashSHA256', 'Hash SHA-256', 64, 'Calculado pelo serviço de leitura sobre o ficheiro enviado'),
  escolha('dcont_MetodoLeitura', 'Método de leitura', ['Por ler', 'Código QR', 'Texto do ficheiro', 'Nada encontrado', 'Serviço falhou'], T, 'Como o serviço de leitura obteve o ATCUD'),
  texto('dcont_ATCUD', 'ATCUD lido', 100),
  texto('dcont_NIFEmitente', 'NIF do emitente lido', 20),
  texto('dcont_TipoDocumento', 'Tipo de documento lido', 10),
  soData('dcont_DataDocumento', 'Data do documento lida'),
  decimal('dcont_Total', 'Total lido'),
  inteiro('dcont_DuracaoLeituraMs', 'Duração da leitura (ms)', 'Tempo da chamada ao serviço de leitura, visto pelo fluxo'),
  memo('dcont_RespostaLeitura', 'Resposta do serviço de leitura', 4000),
]) {
  const ln = c.SchemaName.toLowerCase();
  if (await existe(`${E}/Attributes(LogicalName='${ln}')`)) { log.push('existe ' + ln); continue; }
  await chamar('POST', `${E}/Attributes`, c);
  log.push('coluna ' + ln);
}
await chamar('POST', 'PublishXml', { ParameterXml: '<importexportxml><entities><entity>dcont_provaficheiro</entity></entities></importexportxml>' }, cab());
log.push('tabela publicada');

// 3 · Fluxos
const AUTH = "@parameters('$authentication')";
const host = (k, op) => ({ connectionName: REFS[k].api, operationId: op, apiId: '/providers/Microsoft.PowerApps/apis/' + REFS[k].api });
const ref = (k) => ({ [REFS[k].api]: { runtimeSource: 'embedded', connection: { connectionReferenceLogicalName: REFS[k].nome }, api: { name: REFS[k].api } } });
const acao = (k, op, parameters, runAfter = {}) => ({ runAfter, type: 'OpenApiConnection', inputs: { host: host(k, op), parameters, authentication: AUTH } });
const baseParams = { $connections: { defaultValue: {}, type: 'Object' }, $authentication: { defaultValue: {}, type: 'SecureObject' } };
const def = (triggers, actions) => ({ $schema: 'https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#', contentVersion: '1.0.0.0', parameters: baseParams, triggers, actions });
const campoTexto = (titulo, desc) => ({ title: titulo, type: 'string', description: desc, 'x-ms-content-hint': 'TEXT', 'x-ms-dynamically-added': true });

// 3.1 · Enviar: a app manda o ficheiro, o fluxo grava-o na pasta «1 Recebido» e regista o ensaio no Dataverse
const CAMPOS = ['resultado', 'mensagem', 'provaid', 'caminho', 'tamanho', 'metodo', 'atcud'];
const responder = (valores, runAfter) => ({
  runAfter, type: 'Response', kind: 'PowerApp',
  inputs: { statusCode: 200, body: Object.fromEntries(CAMPOS.map((c) => [c, valores[c] ?? ''])), schema: { type: 'object', properties: Object.fromEntries(CAMPOS.map((c) => [c, { title: c, type: 'string', 'x-ms-dynamically-added': true }])) } },
});
const F = "outputs('Criar_ficheiro')";
const L = "body('Ler_documento')";
const LEU = "equals(actions('Ler_documento')?['status'], 'Succeeded')";
const PASTA = "trim(triggerBody()?['text'])";
const NOME = "trim(triggerBody()?['text_1'])";
const enviar = def(
  {
    manual: {
      type: 'Request', kind: 'PowerAppV2',
      inputs: { schema: { type: 'object', required: ['file', 'text', 'text_1'], properties: {
        file: { title: 'Ficheiro', type: 'object', description: 'Ficheiro a guardar', 'x-ms-content-hint': 'FILE', 'x-ms-dynamically-added': true, properties: { name: { type: 'string' }, contentBytes: { type: 'string', format: 'byte' } } },
        text: campoTexto('Pasta', 'Caminho dentro da biblioteca, sem a pasta de estado (ex.: 999999990 - Cliente Teste/2026/12/FT)'),
        text_1: campoTexto('NomeFicheiro', 'Nome final do ficheiro, com a extensão'),
      } } },
    },
  },
  {
    Tentar: {
      runAfter: {}, type: 'Scope',
      actions: {
        // trim(): no ensaio de 8/12/2026 uma pasta com um espaço à frente foi recusada pelo SharePoint («invalid characters»)
        Criar_ficheiro: acao('sp', 'CreateFile', { dataset: SITE, folderPath: `/DocContab/@{${PASTA}}/1 Recebido`, name: `@{${NOME}}`, body: "@triggerBody()?['file']?['contentBytes']" }),
        // Em paralelo com a gravação. Uma leitura falhada não impede o registo: fica «Serviço falhou» e o funcionário completa.
        Ler_documento: acao('lr', 'LerDocumento', { 'body/nome': `@{${NOME}}`, 'body/conteudo': "@triggerBody()?['file']?['contentBytes']" }),
        Registar: acao('dv', 'CreateRecord', {
          entityName: 'dcont_provaficheiros',
          'item/dcont_armazenamento': T, 'item/dcont_estado': T, 'item/dcont_sincronizacao': T,
          'item/dcont_pastabase': `@{${PASTA}}`,
          'item/dcont_nomeficheiro': `@{${NOME}}`,
          'item/dcont_extensao': `@{toLower(last(split(${NOME}, '.')))}`,
          'item/dcont_tamanhobytes': `@${F}?['body/Size']`,
          'item/dcont_caminhosharepoint': `@${F}?['body/Path']`,
          'item/dcont_idsharepoint': `@${F}?['body/Id']`,
          'item/dcont_itemidsharepoint': `@${F}?['body/ItemId']`,
          'item/dcont_metodoleitura': `@if(${LEU}, coalesce(json('{"qr":${T + 1},"texto":${T + 2},"nenhum":${T + 3}}')?[${L}?['metodo']], ${T + 3}), ${T + 4})`,
          'item/dcont_hashsha256': `@${L}?['sha256']`,
          'item/dcont_atcud': `@${L}?['atcud']`,
          'item/dcont_nifemitente': `@${L}?['dados']?['nifEmitente']`,
          'item/dcont_tipodocumento': `@${L}?['dados']?['tipoDocumento']`,
          'item/dcont_datadocumento': `@${L}?['dados']?['dataDocumento']`,
          'item/dcont_total': `@${L}?['dados']?['total']`,
          'item/dcont_duracaoleiturams': "@div(sub(ticks(actions('Ler_documento')?['endTime']), ticks(actions('Ler_documento')?['startTime'])), 10000)",
          'item/dcont_respostaleitura': `@{take(string(coalesce(${L}, actions('Ler_documento')?['error'])), 3900)}`,
        }, { Criar_ficheiro: ['Succeeded'], Ler_documento: ['Succeeded', 'Failed', 'TimedOut'] }),
        Responder_ok: responder({ resultado: 'ok', mensagem: `@{if(${LEU}, 'Ficheiro guardado e lido.', 'Ficheiro guardado. A leitura falhou: o funcionário completa os dados.')}`, provaid: "@{outputs('Registar')?['body/dcont_provaficheiroid']}", caminho: `@{${F}?['body/Path']}`, tamanho: `@{${F}?['body/Size']}`, metodo: `@{${L}?['metodo']}`, atcud: `@{${L}?['atcud']}` }, { Registar: ['Succeeded'] }),
      },
    },
    Tratar_erro: {
      runAfter: { Tentar: ['Failed', 'TimedOut'] }, type: 'Scope',
      actions: {
        Responder_erro: responder({ resultado: 'erro', mensagem: "@{take(string(result('Tentar')), 1000)}" }, {}),
        // sem isto a execução fica «Succeeded» mesmo quando o envio falhou, e o histórico esconde os erros
        Terminar_com_falha: { runAfter: { Responder_erro: ['Succeeded', 'Failed', 'Skipped'] }, type: 'Terminate', inputs: { runStatus: 'Failed', runError: { code: 'Falha', message: "@{take(string(result('Tentar')), 500)}" } } },
      },
    },
  },
);

// 3.2 · Mover: quando o estado muda no Dataverse, o ficheiro vai para a pasta do novo estado e o caminho novo fica gravado
const B = (c) => `triggerOutputs()?['body/${c}']`;
const SEG = `split(${B('dcont_caminhosharepoint')}, '/')`;
const mover = def(
  {
    Quando_o_estado_muda: {
      type: 'OpenApiConnectionWebhook',
      inputs: { host: host('dv', 'SubscribeWebhookTrigger'), parameters: { 'subscriptionRequest/message': 3, 'subscriptionRequest/entityname': 'dcont_provaficheiro', 'subscriptionRequest/scope': 4, 'subscriptionRequest/filteringattributes': 'dcont_estado' }, authentication: AUTH },
    },
  },
  {
    Sem_ficheiro_no_SharePoint: {
      runAfter: {}, type: 'If',
      expression: { equals: [`@empty(${B('dcont_idsharepoint')})`, true] },
      actions: { Terminar_sem_ficheiro: { runAfter: {}, type: 'Terminate', inputs: { runStatus: 'Succeeded' } } },
      else: { actions: {} },
    },
    Pastas_de_estado: {
      runAfter: { Sem_ficheiro_no_SharePoint: ['Succeeded'] }, type: 'Compose',
      inputs: { [T]: '1 Recebido', [T + 1]: '2 Em validação', [T + 2]: '3 Validado', [T + 3]: '4 Arquivado', [T + 4]: 'Exceção' },
    },
    Tentar: {
      runAfter: { Pastas_de_estado: ['Succeeded'] }, type: 'Scope',
      actions: {
        Destino: { runAfter: {}, type: 'Compose', inputs: `@{join(take(${SEG}, sub(length(${SEG}), 2)), '/')}/@{outputs('Pastas_de_estado')?[string(${B('dcont_estado')})]}` },
        // A referência do conector mostra a chave «path», mas a ativação só aceita «parameters/path» (8/12/2026),
        // como as do Mover ficheiro: os parâmetros do corpo destas ações levam o prefixo parameters/.
        Criar_pasta: acao('sp', 'CreateNewFolder', { dataset: SITE, table: BIBLIOTECA, 'parameters/path': "@{substring(outputs('Destino'), length('/DocContab/'))}" }, { Destino: ['Succeeded'] }),
        Mover_ficheiro: acao('sp', 'MoveFileAsync', {
          dataset: SITE, 'parameters/sourceFileId': `@${B('dcont_idsharepoint')}`, 'parameters/destinationDataset': SITE,
          'parameters/destinationFolderPath': "@{outputs('Destino')}", 'parameters/nameConflictBehavior': 1,
        }, { Criar_pasta: ['Succeeded', 'Failed'] }),
        Gravar_caminho_novo: acao('dv', 'UpdateOnlyRecord', {
          entityName: 'dcont_provaficheiros', recordId: `@${B('dcont_provaficheiroid')}`,
          'item/dcont_caminhosharepoint': "@outputs('Mover_ficheiro')?['body/Path']",
          'item/dcont_idsharepoint': "@outputs('Mover_ficheiro')?['body/Id']",
          'item/dcont_sincronizacao': T, 'item/dcont_erromovimento': '',
        }, { Mover_ficheiro: ['Succeeded'] }),
      },
    },
    // Grava só o nome e a mensagem de cada ação que falhou. No ensaio 3 (8/12/2026), o resultado inteiro do Tentar,
    // cortado aos 3900 carateres, ficava sem a ação que tinha falhado.
    Tratar_erro: {
      runAfter: { Tentar: ['Failed', 'TimedOut'] }, type: 'Scope',
      actions: {
        Acoes_falhadas: { runAfter: {}, type: 'Query', inputs: { from: "@result('Tentar')", where: "@equals(item()?['status'], 'Failed')" } },
        Mensagens_de_erro: {
          runAfter: { Acoes_falhadas: ['Succeeded'] }, type: 'Select',
          inputs: { from: "@body('Acoes_falhadas')", select: "@concat(item()?['name'], ': ', coalesce(item()?['error']?['message'], item()?['outputs']?['body']?['message'], item()?['outputs']?['body']?['error']?['message'], item()?['code']))" },
        },
        Marcar_falha: acao('dv', 'UpdateOnlyRecord', {
          entityName: 'dcont_provaficheiros', recordId: `@${B('dcont_provaficheiroid')}`,
          'item/dcont_sincronizacao': T + 2, 'item/dcont_erromovimento': "@{take(join(body('Mensagens_de_erro'), ' | '), 3900)}",
        }, { Mensagens_de_erro: ['Succeeded'] }),
        Terminar_com_falha: { runAfter: { Marcar_falha: ['Succeeded', 'Failed'] }, type: 'Terminate', inputs: { runStatus: 'Failed', runError: { code: 'MovimentoFalhado', message: "@{take(join(body('Mensagens_de_erro'), ' | '), 500)}" } } },
      },
    },
  },
);

const FLUXOS = [
  { nome: 'DocContabPoC_Enviar', desc: 'Prova de conceito. Recebe um ficheiro da app, grava-o na biblioteca DocContab (pasta 1 Recebido), lê-o no serviço de leitura (código QR, ATCUD, SHA-256) e regista o ensaio no Dataverse com o caminho, o identificador e os dados lidos.', refs: { ...ref('sp'), ...ref('dv'), ...ref('lr') }, def: enviar },
  { nome: 'DocContabPoC_Mover', desc: 'Prova de conceito. Quando o estado de um ensaio muda, move o ficheiro para a pasta do novo estado e grava o caminho e o identificador novos. Um movimento falhado fica em Falhou, com o erro.', refs: { ...ref('sp'), ...ref('dv') }, def: mover },
];
const ids = {};
for (const f of FLUXOS) {
  const clientdata = JSON.stringify({ properties: { connectionReferences: f.refs, definition: f.def, templateName: null }, schemaVersion: '1.0.0.0' });
  const ex = await get('workflows?$select=workflowid,statecode&$filter=' + encodeURIComponent(`category eq 5 and name eq '${f.nome}'`));
  if (ex.value.length) {
    const id = ex.value[0].workflowid;
    if (ex.value[0].statecode === 1) await chamar('PATCH', `workflows(${id})`, { statecode: 0, statuscode: 1 });
    await chamar('PATCH', `workflows(${id})`, { clientdata, description: f.desc });
    log.push('fluxo atualizado ' + f.nome); ids[f.nome] = id;
  } else {
    const w = await chamar('POST', 'workflows', { name: f.nome, description: f.desc, category: 5, type: 1, primaryentity: 'none', clientdata });
    log.push('fluxo criado ' + f.nome); ids[f.nome] = w.workflowid;
  }
}
for (const [nome, id] of Object.entries(ids)) {
  const r = await fetch(API + `workflows(${id})`, { method: 'PATCH', headers: H, body: JSON.stringify({ statecode: 1, statuscode: 2 }) });
  log.push('ativar ' + nome + ' ' + r.status + (r.ok ? '' : ' ' + (await r.text()).slice(0, 500)));
}
({ log, ids });
