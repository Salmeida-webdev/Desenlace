# Desenlace

Central de atendimento com abertura e acompanhamento de chamados, histórico de interações, fila operacional, indicadores, regras de SLA e base de conhecimento.

## Tecnologias

- Next.js compatível com vinext, React e TypeScript
- Cloudflare Workers para renderização e rotas de API
- Cloudflare D1 para chamados, usuários, sessões e artigos
- Cloudflare R2 para anexos
- Netlify como domínio público e proxy para o Worker Cloudflare

## Desenvolvimento

Requisitos: Node.js `>=22.13.0` e npm.

```bash
npm ci
npm run dev
```

A aplicação precisa das bindings D1 `DB` e R2 `BUCKET`. O modo de produção não utiliza os dados de autenticação simulados do ambiente local. Nunca publique chaves ou credenciais no repositório; configure-as como variáveis ou secrets no ambiente de execução.

## Produção

O Worker `desenlace-api` atende a aplicação e usa o D1 `desenlace-prod` e o bucket R2 `desenlace-uploads`. A Netlify publica somente a regra de proxy definida em `netlify-dist/_redirects`, mantendo o domínio `desenlacecentral.netlify.app` na frente do Worker. O Worker precisa estar ativo antes de publicar a regra da Netlify.

## Build

```bash
npm run build
```

O build gera um Worker Cloudflare em `dist/server` e os arquivos de frontend em `dist/client`.

## Dados demonstrativos

Os perfis e registros iniciais são fictícios e servem para demonstração. O fluxo de seleção de perfil não substitui autenticação adequada para uso com dados reais.
