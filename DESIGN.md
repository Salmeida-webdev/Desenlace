# Desenlace — direção visual do produto

## Objetivo

Apresentar uma central de atendimento profissional e acolhedora, em que a pessoa entende o estado do serviço e encontra a próxima ação sem ler uma grade de dados. O conteúdo permanece operacional: os cartões abrem chamados, filtros atualizam resultados, indicadores respondem ao recorte e as regras de SLA podem ser editadas e salvas.

## Linguagem visual

- **Marca:** ameixa profunda `#211b35` como âncora, lima `#d8f36a` para destaque e fundo papel `#f6f6f2` para reduzir o aspecto de planilha.
- **Sinalização:** violeta para navegação e estados iniciais; verde para progresso e sucesso; âmbar para espera; rosa/vermelho para prioridade e atenção. A cor sempre acompanha texto ou ícone.
- **Tipografia:** títulos editoriais em Instrument Serif; interface em Inter/system sans. Títulos de página grandes; dados de leitura rápida em escala maior que metadados.
- **Superfícies:** cartões brancos com contorno sutil, raio de 14–18 px e elevação apenas em hover/foco; cartões escuros reservados para destaques e saúde operacional.
- **Ritmo:** espaçamento de 8 px como unidade; grids fluidos com `minmax(0, 1fr)`; áreas de conteúdo longas quebram em cartões em vez de linhas compactas.
- **Movimento:** transições curtas em hover e foco; respeitar `prefers-reduced-motion`.

## Composição por área

1. **Visão geral:** métricas clicáveis, fluxo por etapa e cartões de chamados prioritários e recentes; gráfico de tendência e resumo de saúde operacional.
2. **Fila:** resumo clicável, filtros, busca e alternância entre cartões e colunas; cartões de chamado com prioridade, SLA, responsável e atualização, em vez de linhas compactas.
3. **Meu atendimento:** hero de ajuda, chamados como cartões de acompanhamento com barra de progresso e consulta de protocolo em painel lateral.
4. **Conhecimento:** busca, categorias como filtros rápidos e artigos em cartões com imagem, categoria, tempo de leitura e abertura do conteúdo.
5. **Indicadores:** filtros temporais e de categoria, métricas, gráficos por volume, categoria, estado e SLA.
6. **Configurar SLAs:** seletor interativo de prioridade e cartões de categoria com campos editáveis, unidades visíveis e salvamento por regra.

## Interação e acessibilidade

- Ações clicáveis têm estados de hover/foco e alvos confortáveis; filtros expõem seus rótulos.
- Estados de carregamento, falha e vazio permanecem explícitos.
- Inputs de regra usam labels acessíveis e os chips de prioridade expõem `aria-pressed`.
- Em telas estreitas, os grids passam a uma coluna e os filtros se reorganizam sem rolagem horizontal da página.
- Gráficos mantêm títulos e legendas textuais; status são identificados por texto além de cor.
