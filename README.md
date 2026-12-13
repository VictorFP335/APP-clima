# Clima — Previsão em Tempo Real & Assistente com IA

[![Design Engineering: emilkowalski/skills](https://img.shields.io/badge/Design%20Skill-emilkowalski%2Fskills-18181b?style=flat-square&logo=github)](https://github.com/emilkowalski/skills)

Aplicativo web moderno e instalável (**PWA**) para consulta meteorológica em tempo real em qualquer cidade do mundo, integrado com inteligência artificial via **Vercel AI SDK v7**.

> **Destaque de Design & Engenharia:** Neste projeto utilizei a skill **[emilkowalski/skills: Skills for Designers and Engineers](https://github.com/emilkowalski/skills)** (criada por Emil Kowalski) para aplicar padrões avançados de UI polish, tipografia, profundidade e animações fluidas.

---

## ✨ Funcionalidades

- **Previsão em Tempo Real & Próximos 5 Dias:** Temperatura atual, sensação térmica, máxima/mínima, umidade, vento, precipitação, horário local exato (fuso IANA da cidade) e barras visuais de amplitude térmica para os próximos 5 dias via **Open-Meteo** (sem necessidade de chave de API meteorológica).
- **Capitais em Um Toque:** Painel lateral com atualização em lote para **São Paulo**, **Rio de Janeiro**, **Belo Horizonte**, **Brasília**, **Buenos Aires**, **Nova York**, **Londres**, **Paris**, **Lisboa** e **Tóquio**, além de busca global com tratamento acessível de erros inline e fallback offline.
- **Assistente de Clima com IA (`ToolLoopAgent`):** Drawer lateral/inferior integrado à Vercel Function `/api/chat` usando **Vercel AI SDK v7** e **Vercel AI Gateway**, equipado com ferramentas em tempo real:
  - `getCityWeather` — consulta clima atual e previsão de 5 dias de qualquer cidade;
  - `compareCitiesWeather` — compara simultaneamente de 2 a 5 destinos;
  - `getOutfitAndActivityAdvice` — recomenda roupas, acessórios e melhores atividades conforme temperatura, vento, chuva e período do dia;
  - *Fallback inteligente:* funciona localmente com dados reais da Open-Meteo mesmo antes de configurar credenciais de IA.
- **Unidades & Temas Dinâmicos:** Alternância instantânea entre **Celsius (`°C`)** e **Fahrenheit (`°F`)** com *segmented control* deslizante na GPU, além de **Modo Claro e Escuro** sincronizado com o sistema operacional e com a barra de status do celular.
- **PWA Instalável (Android & iOS):** Manifesto Web (`display: standalone`), Service Worker com cache rápido do *app shell*, ícones adaptativos (*maskable* e `apple-touch-icon`), suporte a *notch* (`safe-area-inset`) e botão **Instalar App** integrado.

---

## 🎨 Design Engineering (`emilkowalski/skills`)

Toda a interface e as micro-interações foram construídas aplicando a skill **[emilkowalski/skills: Skills for Designers and Engineers](https://github.com/emilkowalski/skills)** (`emil-design-eng`, `animate` e `apple-design`):

- **Tipografia estável:** Fonte `Inter` com `-webkit-font-smoothing: antialiased` e `font-variant-numeric: tabular-nums` em todos os indicadores numéricos para eliminar *layout shift*.
- **Geometria e profundidade:** Raios de borda concêntricos (`outer = inner + padding`) e sombras translúcidas em camadas no lugar de bordas rígidas, preservando `border: 1px solid transparent` para modos de alto contraste.
- **Movimento natural e interrompível:** Curvas `cubic-bezier(0.23, 1, 0.32, 1)` e `cubic-bezier(0.32, 0.72, 0, 1)` abaixo de `300ms`, zero `ease-in`, zero `scale(0)`, feedback tátil em `:active`, animações nativas com `@starting-style` e proteção `@media (hover: hover)` para telas de toque.
- **Acessibilidade:** Respeito integral a `prefers-reduced-motion`, foco visível (`:focus-visible`), `aria-invalid` sincronizado e anúncios via *live region*.

---

## 🗂️ Estrutura do Projeto

```text
├── api/
│   └── chat.mjs             # Vercel Function (Node.js / Fluid Compute) com ToolLoopAgent
├── icons/                   # Ícones PWA (SVG, 180x180 iOS, 192x192, 512x512 e maskable)
├── index.html               # Estrutura semântica, controles, card principal e drawer de IA
├── styles.css               # Design tokens (light/dark), layout responsivo e animações
├── script.js                # Lógica Open-Meteo, streaming NDJSON do agente e instalação PWA
├── manifest.webmanifest     # Manifesto PWA standalone
├── sw.js                    # Service Worker (cache do app shell + rede livre para APIs)
├── vercel.json              # Configuração de Vercel Functions e cabeçalhos PWA
├── .env.example             # Exemplo de variáveis opcionais para desenvolvimento local
└── package.json             # Dependências (ai v7, zod, @vercel/functions)
```

---

## 🚀 Como Executar Localmente

### Pré-requisitos
- **Node.js 22+**

### Passo a passo

1. Instale as dependências:
   ```bash
   npm install
   ```

2. **(Opcional)** Configure o modelo/chave do Vercel AI Gateway para rodar fora da Vercel copiando `.env.example` para `.env.local`:
   ```env
   AI_GATEWAY_API_KEY=sua_chave_aqui
   AI_GATEWAY_MODEL=google/gemini-3.8-flash
   ```
   > Sem chave configurada localmente, o endpoint `/api/chat` ativa automaticamente o modo consultor local com dados reais da Open-Meteo.

3. Inicie o ambiente de desenvolvimento com a Vercel CLI:
   ```bash
   npx vercel dev
   ```

---

## ☁️ Deploy na Vercel & Observabilidade

1. Importe o repositório na [Vercel](https://vercel.com/new).
2. Nenhuma configuração manual de build é necessária — a Vercel serve os arquivos estáticos, publica `api/chat.mjs` no **Fluid Compute (Node.js)** e autentica automaticamente no **Vercel AI Gateway** via `VERCEL_OIDC_TOKEN`.
3. **Custom Metrics:** A função emite automaticamente métricas com `@vercel/functions`:
   - `weather_agent.requests`
   - `weather_agent.duration_ms`
   - `weather_agent.tool_calls`

   Para consultá-las via CLI após o deploy:
   ```bash
   vc metrics schema
   ```

---

## 📱 Como Instalar no Celular (PWA)

Acesse a URL publicada (`.vercel.app`) pelo navegador do celular:

- **Android (Chrome / Edge):** Toque no botão **Instalar App** na barra superior da página *(ou abra o menu `⋮` → **Instalar aplicativo**)*.
- **iPhone / iPad (Safari):** Toque em **Compartilhar (`↑`)** → **Adicionar à Tela de Início** → **Adicionar**.
