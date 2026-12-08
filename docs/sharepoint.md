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

A pasta do tipo é `SEM-ATCUD` sempre que o documento não tem ATCUD, seja qual for o tipo. O nome de cada ficheiro é a data, o tipo, o NIF do emitente e o ATCUD, por exemplo `20261125_FT_999999991_JFM3K7PQ-1102.pdf`, e sem ATCUD usa a referência interna do documento (`DOC-000123`).

Quando o estado muda no Dataverse, um fluxo move o ficheiro para a pasta do novo estado com a ação Mover ficheiro do conector SharePoint e grava no documento o caminho e o identificador devolvidos. Um movimento que falha deixa o documento com a sincronização em Falhou e uma linha no registo de atividade, para reprocessamento.
