import { ToolLoopAgent, tool, isStepCount } from 'ai';
import { metric } from '@vercel/functions';
import { z } from 'zod';

const DEFAULT_GATEWAY_MODEL = 'google/gemini-3.8-flash';

function describeWmoCode(code, isDay = 1) {
  if (code === 0) return isDay ? 'Céu limpo' : 'Noite limpa';
  if (code === 1) return 'Predomínio de sol';
  if (code === 2) return 'Parcialmente nublado';
  if (code === 3) return 'Nublado';
  if (code === 45 || code === 48) return 'Neblina';
  if (code >= 51 && code <= 57) return 'Garoa';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return code === 65 || code === 82 ? 'Chuva forte' : 'Chuva';
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'Neve';
  if (code >= 95) return 'Tempestade';
  return 'Tempo variável';
}

async function fetchLiveCityWeather(cityQuery, abortSignal) {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    cityQuery.trim()
  )}&count=1&language=pt&format=json`;

  const geoRes = await fetch(geoUrl, { signal: abortSignal });
  if (!geoRes.ok) {
    throw new Error(`Falha ao localizar cidade (${geoRes.status})`);
  }
  const geoJson = await geoRes.json();
  const place = geoJson.results?.[0];

  if (!place) {
    return {
      found: false,
      query: cityQuery,
      error: `Cidade "${cityQuery}" não encontrada.`,
    };
  }

  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&timezone=auto&forecast_days=5`;

  const weatherRes = await fetch(forecastUrl, { signal: abortSignal });
  if (!weatherRes.ok) {
    throw new Error(`Falha ao consultar previsão (${weatherRes.status})`);
  }
  const weatherJson = await weatherRes.json();
  const cur = weatherJson.current;
  const daily = weatherJson.daily;

  const nextDays = (daily?.time || []).slice(0, 5).map((date, idx) => ({
    date,
    condition: describeWmoCode(daily.weather_code?.[idx] ?? 0, 1),
    maxC: Math.round(daily.temperature_2m_max?.[idx] ?? cur.temperature_2m),
    minC: Math.round(daily.temperature_2m_min?.[idx] ?? cur.temperature_2m),
    rainChancePct: daily.precipitation_probability_max?.[idx] ?? null,
  }));

  return {
    found: true,
    city: place.name,
    country: place.country || place.admin1 || '',
    timezone: weatherJson.timezone || place.timezone || 'UTC',
    condition: describeWmoCode(cur.weather_code, cur.is_day),
    isDay: Boolean(cur.is_day),
    tempC: Math.round(cur.temperature_2m * 10) / 10,
    feelsLikeC: Math.round(cur.apparent_temperature * 10) / 10,
    humidityPct: cur.relative_humidity_2m,
    windKmh: Math.round(cur.wind_speed_10m),
    precipitationMm: cur.precipitation ?? 0,
    forecast5Days: nextDays,
  };
}

function buildOutfitRecommendations({ tempC, windKmh, precipMm, isDay }) {
  const layers = [];
  const accessories = [];

  if (tempC < 10) {
    layers.push('Casaco pesado ou jaqueta térmica', 'Segunda pele ou suéter');
  } else if (tempC < 18) {
    layers.push('Jaqueta leve, moletom ou cardigã', 'Calça comprida');
  } else if (tempC < 26) {
    layers.push('Camiseta ou camisa leve', 'Agasalho fino opcional para a noite');
  } else {
    layers.push('Roupas leves, frescas e respiráveis (algodão ou linho)');
  }

  if (precipMm > 0.2) {
    accessories.push('Guarda-chuva ou capa impermeável', 'Calçado resistente à água');
  }
  if (windKmh >= 22) {
    accessories.push('Corta-vento');
  }
  if (isDay && precipMm === 0 && tempC >= 20) {
    accessories.push('Óculos de sol e protetor solar');
  }
  if (tempC >= 27) {
    accessories.push('Garrafa de água para hidratação');
  }

  const activityTip =
    precipMm > 1
      ? 'Prefira atividades em ambientes cobertos ou leve proteção contra chuva.'
      : tempC >= 16 && tempC <= 28 && windKmh < 28
        ? 'Excelente janela para caminhadas, corrida ou passeios ao ar livre.'
        : tempC > 28
          ? 'Evite exposição solar intensa entre 11h e 16h; priorize locais ventilados.'
          : 'Bom para passeios desde que bem agasalhado contra o frio/vento.';

  return {
    comfortLevel:
      tempC < 12 ? 'Frio' : tempC < 19 ? 'Ameno/Fresco' : tempC <= 27 ? 'Agradável' : 'Quente',
    layers,
    accessories,
    activityTip,
  };
}

const weatherTools = {
  getCityWeather: tool({
    description:
      'Consulta o clima atual em tempo real e a previsão de 5 dias de qualquer cidade do mundo via Open-Meteo.',
    inputSchema: z.object({
      city: z.string().describe('Nome da cidade (ex: São Paulo, Tóquio, Lisboa, Paris)'),
    }),
    execute: async ({ city }, { abortSignal }) => fetchLiveCityWeather(city, abortSignal),
  }),

  compareCitiesWeather: tool({
    description:
      'Compara o clima atual e a previsão de 2 a 5 cidades simultaneamente para ajudar a escolher destinos ou comparar temperaturas.',
    inputSchema: z.object({
      cities: z
        .array(z.string())
        .min(2)
        .max(5)
        .describe('Lista de cidades a comparar'),
    }),
    execute: async ({ cities }, { abortSignal }) => {
      const results = await Promise.all(
        cities.map((c) => fetchLiveCityWeather(c, abortSignal).catch((err) => ({
          found: false,
          query: c,
          error: err.message,
        })))
      );
      return { comparisons: results };
    },
  }),

  getOutfitAndActivityAdvice: tool({
    description:
      'Gera recomendações práticas de vestimenta, acessórios e atividades com base na temperatura (°C), vento (km/h), chuva (mm) e período do dia.',
    inputSchema: z.object({
      tempC: z.number().describe('Temperatura em graus Celsius'),
      windKmh: z.number().describe('Velocidade do vento em km/h'),
      precipMm: z.number().describe('Precipitação atual em milímetros'),
      isDay: z.boolean().describe('True se for dia no local, false se for noite'),
    }),
    execute: async (input) => buildOutfitRecommendations(input),
  }),
};

function createWeatherAgent(modelId, activeContext) {
  const contextLine = activeContext?.city
    ? `Contexto atual da tela do usuário: Cidade selecionada = ${activeContext.city} (${activeContext.country || ''}), unidade preferida = °${activeContext.unit || 'C'}.`
    : '';

  return new ToolLoopAgent({
    model: modelId,
    stopWhen: isStepCount(6),
    tools: weatherTools,
    instructions: `Você é o Assistente Meteorológico inteligente do aplicativo Clima.
Responda sempre em português brasileiro (pt-BR), de forma clara, elegante, concisa e útil.
${contextLine}

Regras:
1. Sempre use a ferramenta "getCityWeather" (ou "compareCitiesWeather" para múltiplas cidades) antes de afirmar temperaturas ou previsões reais. Se o usuário não mencionar uma cidade específica (ex: "Que roupa devo usar hoje?" ou "Vai chover amanhã?"), consulte a cidade selecionada na tela do usuário.
2. Quando o usuário perguntar sobre roupas, corrida, passeio ou viagem, combine os dados reais do clima com "getOutfitAndActivityAdvice".
3. Respeite a unidade preferida do usuário (°C ou °F) ao apresentar números, incluindo a conversão se estiver em °F.
4. Formate respostas com parágrafos curtos ou tópicos diretos, sem enrolação.`,
  });
}

function hasGatewayCredentials() {
  return Boolean(
    process.env.AI_GATEWAY_API_KEY ||
      process.env.VERCEL_OIDC_TOKEN ||
      process.env.VERCEL
  );
}

function extractCityFromPrompt(userText, fallbackCity) {
  const patterns = [
    /\b(?:em|para|de|no|na)\s+([A-ZÀ-Úa-zà-ú][A-ZÀ-Úa-zà-ú\s'-]{1,32})(?:\?|$|\.|,|!)/i,
    /^([A-ZÀ-Úa-zà-ú][A-ZÀ-Úa-zà-ú\s'-]{1,28})$/i,
  ];
  const stopWords = new Set([
    'hoje',
    'amanha',
    'amanhã',
    'agora',
    'fim de semana',
    'semana',
    'casa',
    'sair',
    'correr',
    'viajar',
  ]);

  for (const regex of patterns) {
    const match = userText.match(regex);
    if (match?.[1]) {
      const candidate = match[1].trim();
      if (!stopWords.has(candidate.toLowerCase())) {
        return candidate;
      }
    }
  }
  return fallbackCity || 'São Paulo';
}

function formatUnitTemp(tempC, unit) {
  if (unit === 'F') {
    return `${Math.round((tempC * 9) / 5 + 32)}°F`;
  }
  return `${Math.round(tempC)}°C`;
}

async function streamLocalSmartFallback({ writer, encoder, messages, context, signal }) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const text = typeof lastUser?.content === 'string' ? lastUser.content : '';
  const targetCity = extractCityFromPrompt(text, context?.city);
  const unit = context?.unit === 'F' ? 'F' : 'C';

  const send = (payload) => writer.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));

  send({
    type: 'tool-start',
    toolName: 'getCityWeather',
    label: `Consultando clima em ${targetCity}...`,
  });

  const weather = await fetchLiveCityWeather(targetCity, signal);

  if (!weather.found) {
    send({
      type: 'tool-end',
      toolName: 'getCityWeather',
      ok: false,
      summary: weather.error,
    });
    send({
      type: 'text-delta',
      text: `Não consegui localizar **${targetCity}** no serviço meteorológico. Tente informar o nome de outra cidade (por exemplo: *São Paulo*, *Lisboa* ou *Tóquio*).`,
    });
    send({ type: 'done', mode: 'local-fallback' });
    return;
  }

  send({
    type: 'tool-end',
    toolName: 'getCityWeather',
    ok: true,
    summary: `${weather.city}: ${formatUnitTemp(weather.tempC, unit)} · ${weather.condition}`,
    cityData: {
      city: weather.city,
      country: weather.country,
    },
  });

  const advice = buildOutfitRecommendations({
    tempC: weather.tempC,
    windKmh: weather.windKmh,
    precipMm: weather.precipitationMm,
    isDay: weather.isDay,
  });

  const tomorrow = weather.forecast5Days?.[1];
  const lines = [
    `Em **${weather.city}** (${weather.country}), faz **${formatUnitTemp(weather.tempC, unit)}** agora com **${weather.condition.toLowerCase()}** (sensação de ${formatUnitTemp(weather.feelsLikeC, unit)}, umidade de ${weather.humidityPct}% e vento de ${weather.windKmh} km/h).`,
    '',
    `**Sugestão para hoje (${advice.comfortLevel}):**`,
    `• **Vestimenta:** ${advice.layers.join('; ')}.`,
  ];

  if (advice.accessories.length > 0) {
    lines.push(`• **Acessórios:** ${advice.accessories.join('; ')}.`);
  }
  lines.push(`• **Atividades:** ${advice.activityTip}`);

  if (tomorrow) {
    const rainInfo =
      tomorrow.rainChancePct !== null ? ` (${tomorrow.rainChancePct}% de chance de chuva)` : '';
    lines.push(
      '',
      `**Amanhã:** ${tomorrow.condition.toLowerCase()}, com máxima de **${formatUnitTemp(tomorrow.maxC, unit)}** e mínima de **${formatUnitTemp(tomorrow.minC, unit)}**${rainInfo}.`
    );
  }

  const fullText = lines.join('\n');
  const chunks = fullText.match(/.{1,28}(\s|$)|\S+/g) || [fullText];
  for (const chunk of chunks) {
    send({ type: 'text-delta', text: chunk });
  }

  send({ type: 'done', mode: 'local-fallback' });
}

function describeToolLabel(toolName, input) {
  if (toolName === 'getCityWeather') {
    return `Consultando clima em ${input?.city || 'cidade'}...`;
  }
  if (toolName === 'compareCitiesWeather') {
    return `Comparando ${(input?.cities || []).join(', ')}...`;
  }
  if (toolName === 'getOutfitAndActivityAdvice') {
    return 'Calculando recomendação de roupas e atividades...';
  }
  return `Executando ${toolName}...`;
}

function summarizeToolResult(toolName, output, unit = 'C') {
  if (toolName === 'getCityWeather') {
    if (!output?.found) return output?.error || 'Cidade não encontrada';
    return `${output.city}: ${formatUnitTemp(output.tempC, unit)} · ${output.condition}`;
  }
  if (toolName === 'compareCitiesWeather') {
    const found = (output?.comparisons || []).filter((c) => c.found);
    return `${found.length} cidades comparadas em tempo real`;
  }
  if (toolName === 'getOutfitAndActivityAdvice') {
    return `Conforto térmico: ${output?.comfortLevel || 'calculado'}`;
  }
  return 'Concluído';
}

export async function POST(request) {
  const startedAt = performance.now();
  let outcome = 'success';

  try {
    const body = await request.json();
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const context = body?.context || {};
    const unit = context?.unit === 'F' ? 'F' : 'C';

    const messages = rawMessages
      .filter(
        (m) =>
          (m?.role === 'user' || m?.role === 'assistant') &&
          typeof m?.content === 'string' &&
          m.content.trim().length > 0
      )
      .slice(-14)
      .map((m) => ({
        role: m.role,
        content: m.content.trim(),
      }));

    if (messages.length === 0) {
      outcome = 'bad_request';
      return Response.json(
        { error: 'Envie ao menos uma mensagem para o agente.' },
        { status: 400 }
      );
    }

    const modelId = process.env.AI_GATEWAY_MODEL || DEFAULT_GATEWAY_MODEL;
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const send = (payload) =>
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));

        if (!hasGatewayCredentials()) {
          outcome = 'local_fallback';
          try {
            await streamLocalSmartFallback({
              writer: controller,
              encoder,
              messages,
              context,
              signal: request.signal,
            });
          } catch (fallbackErr) {
            outcome = 'error';
            console.error('Weather fallback error:', fallbackErr);
            send({
              type: 'error',
              message: 'Não foi possível consultar os dados meteorológicos agora.',
            });
          } finally {
            metric('weather_agent.requests', 1, { outcome });
            metric('weather_agent.duration_ms', Math.round(performance.now() - startedAt), {
              outcome,
            });
            controller.close();
          }
          return;
        }

        try {
          const agent = createWeatherAgent(modelId, context);
          const result = await agent.stream({
            messages,
            abortSignal: request.signal,
            onToolExecutionStart({ toolCall }) {
              send({
                type: 'tool-start',
                toolCallId: toolCall.toolCallId,
                toolName: toolCall.toolName,
                label: describeToolLabel(toolCall.toolName, toolCall.input),
              });
            },
            onToolExecutionEnd({ toolCall, toolOutput }) {
              const ok = toolOutput.type === 'tool-result';
              metric('weather_agent.tool_calls', 1, {
                tool: toolCall.toolName,
                outcome: ok ? 'success' : 'error',
              });

              send({
                type: 'tool-end',
                toolCallId: toolCall.toolCallId,
                toolName: toolCall.toolName,
                ok,
                summary: ok
                  ? summarizeToolResult(toolCall.toolName, toolOutput.output, unit)
                  : 'Erro ao consultar ferramenta',
              });
            },
          });

          let emittedChars = 0;
          for await (const delta of result.textStream) {
            emittedChars += delta.length;
            send({ type: 'text-delta', text: delta });
          }

          if (emittedChars === 0) {
            throw new Error('Empty stream from AI Gateway');
          }

          send({ type: 'done', mode: 'ai-gateway', model: modelId });
        } catch (aiErr) {
          console.error('AI Gateway stream error, falling back to live Open-Meteo advisor:', aiErr);
          outcome = 'gateway_fallback';
          try {
            await streamLocalSmartFallback({
              writer: controller,
              encoder,
              messages,
              context,
              signal: request.signal,
            });
          } catch (innerErr) {
            outcome = 'error';
            console.error('Fallback also failed:', innerErr);
            send({
              type: 'error',
              message: 'Não foi possível responder agora. Tente novamente em instantes.',
            });
          }
        } finally {
          metric('weather_agent.requests', 1, { outcome });
          metric('weather_agent.duration_ms', Math.round(performance.now() - startedAt), {
            outcome,
          });
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
      },
    });
  } catch (error) {
    outcome = 'error';
    console.error('POST /api/chat unhandled error:', error);
    metric('weather_agent.requests', 1, { outcome });
    metric('weather_agent.duration_ms', Math.round(performance.now() - startedAt), { outcome });
    return Response.json(
      { error: 'Erro interno ao processar mensagem do agente.' },
      { status: 500 }
    );
  }
}
