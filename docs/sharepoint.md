# Armazenamento dos ficheiros no SharePoint

Os ficheiros do DocContab ficam numa biblioteca própria de um site de comunicação no tenant da escola, criado a 8/12/2026 pela API do SharePoint (`SPSiteManager/create`) com a sessão do Ricardo.

- **Site:** `https://estgl.sharepoint.com/sites/DocContabRGJCA`, título DocContab, língua português (2070), design em branco, partilha por email desligada. É um site de comunicação e não um site de equipa, para não criar um grupo do Microsoft 365, com caixa de correio e calendário, no tenant da escola. As permissões ficam só no site, que é o que a app e os fluxos precisam.
- **Biblioteca:** `DocContab` (`/sites/DocContabRGJCA/DocContab`, identificador `e318e372-70dc-462e-939f-d0833c8c029b`), com o histórico de versões ativo, até 500 versões principais. Fica separada da biblioteca «Documentos» que o site traz por omissão, para que as permissões e a estrutura de pastas sejam só as do DocContab.

- **Ligação:** os fluxos chegam ao SharePoint pela referência de ligação `dcont_doccontabsharepoint` («DocContab · SharePoint»), criada a 8/12/2026 na solução DocContab pela Web API. Aponta para a ligação SharePoint que o Ricardo criou com a sua conta da escola. A ligação não viaja com a solução: quem importar a solução noutro ambiente associa a referência a uma ligação sua.

## Estrutura de pastas

As pastas não são criadas de antemão. O fluxo de envio cria, quando faltam, as pastas do caminho de cada documento:

```
DocContab/
  <NIF> - <Nome do cliente>/
    <Ano>/
      <MM>/                      mês do período contabilístico, não da data do documento
        <FT | FS | FR | NC | ND | RC | OU | SEM-ATCUD>/
          1 Recebido/
          2 Em validação/
          3 Validado/
          4 Arquivado/
          Exceção/
```

O nome e o caminho são sempre atribuídos pela app e pelos fluxos, nunca escritos à mão: o cliente só submete o ficheiro. O ficheiro entra com o nome provisório `<data de submissão>_<referência>.<extensão>` (por exemplo `20261208_DOC-000123.pdf`) na pasta `SEM-ATCUD/1 Recebido` do período. Quando o ATCUD fica conhecido, lido pelo código QR (no telemóvel ou pelo serviço de leitura, no computador) ou completado pelo funcionário na validação, o fluxo renomeia o ficheiro para o nome definitivo, que é a data do documento, o tipo, o NIF do emitente e o ATCUD (por exemplo `20261125_FT_999999991_JFM3K7PQ-1102.pdf`), e move-o para a pasta do tipo. Um documento que nunca venha a ter ATCUD (estrangeiro, anterior a 2023 ou não fiscal) fica em `SEM-ATCUD` com a referência interna no nome. As regras completas estão em `dataverse/schema.md`, na secção da atribuição automática.

Quando o estado muda no Dataverse, um fluxo move o ficheiro para a pasta do novo estado com a ação Mover ficheiro do conector SharePoint e grava no documento o caminho e o identificador devolvidos. Um movimento que falha deixa o documento com a sincronização em Falhou e uma linha no registo de atividade, para reprocessamento.
