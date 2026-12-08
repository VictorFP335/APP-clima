/* ==========================================================================
   Clima App — Real-Time Weather & Fluid UI Logic
   - Open-Meteo Geocoding + Forecast API (no API key required) + instant fallback
   - Interruptible transitions & AbortController race safety
   - Accessible inline error states (aria-invalid + aria-describedby + live region)
   - Instant °C / °F conversion & system-aware Light/Dark theme toggle
   ========================================================================== */

const CAPITALS = [
    {
        id: 'sao-paulo',
        name: 'São Paulo',
        country: 'Brasil',
        lat: -23.5505,
        lon: -46.6333,
        timezone: 'America/Sao_Paulo',
        fallback: { temp: 22, feels: 23, max: 26, min: 17, humidity: 64, wind: 14, precip: 0, code: 1, isDay: 1 }
    },
    {
        id: 'rio-de-janeiro',
        name: 'Rio de Janeiro',
        country: 'Brasil',
        lat: -22.9068,
        lon: -43.1729,
        timezone: 'America/Sao_Paulo',
        fallback: { temp: 27, feels: 29, max: 30, min: 22, humidity: 70, wind: 16, precip: 0, code: 0, isDay: 1 }
    },
    {
        id: 'belo-horizonte',
        name: 'Belo Horizonte',
        country: 'Brasil',
        lat: -19.9167,
        lon: -43.9345,
        timezone: 'America/Sao_Paulo',
        fallback: { temp: 24, feels: 24, max: 27, min: 16, humidity: 54, wind: 11, precip: 0, code: 1, isDay: 1 }
    },
    {
        id: 'brasilia',
        name: 'Brasília',
        country: 'Brasil',
        lat: -15.7797,
        lon: -47.9297,
        timezone: 'America/Sao_Paulo',
        fallback: { temp: 26, feels: 25, max: 29, min: 17, humidity: 46, wind: 13, precip: 0, code: 0, isDay: 1 }
    },
    {
        id: 'buenos-aires',
        name: 'Buenos Aires',
        country: 'Argentina',
        lat: -34.6037,
        lon: -58.3816,
        timezone: 'America/Argentina/Buenos_Aires',
        fallback: { temp: 19, feels: 18, max: 22, min: 13, humidity: 62, wind: 18, precip: 0, code: 2, isDay: 1 }
    },
    {
        id: 'nova-york',
        name: 'Nova York',
        country: 'EUA',
        lat: 40.7128,
        lon: -74.006,
        timezone: 'America/New_York',
        fallback: { temp: 11, feels: 9, max: 14, min: 6, humidity: 58, wind: 19, precip: 0, code: 2, isDay: 1 }
    },
    {
        id: 'londres',
        name: 'Londres',
        country: 'Reino Unido',
        lat: 51.5074,
        lon: -0.1278,
        timezone: 'Europe/London',
        fallback: { temp: 10, feels: 8, max: 12, min: 6, humidity: 78, wind: 17, precip: 1.2, code: 61, isDay: 1 }
    },
    {
        id: 'paris',
        name: 'Paris',
        country: 'França',
        lat: 48.8566,
        lon: 2.3522,
        timezone: 'Europe/Paris',
        fallback: { temp: 12, feels: 11, max: 15, min: 7, humidity: 71, wind: 14, precip: 0, code: 3, isDay: 1 }
    },
    {
        id: 'lisboa',
        name: 'Lisboa',
        country: 'Portugal',
        lat: 38.7223,
        lon: -9.1393,
        timezone: 'Europe/Lisbon',
        fallback: { temp: 17, feels: 17, max: 20, min: 12, humidity: 65, wind: 16, precip: 0, code: 1, isDay: 1 }
    },
    {
        id: 'toquio',
        name: 'Tóquio',
        country: 'Japão',
        lat: 35.6762,
        lon: 139.6503,
        timezone: 'Asia/Tokyo',
        fallback: { temp: 15, feels: 14, max: 18, min: 10, humidity: 55, wind: 12, precip: 0, code: 0, isDay: 0 }
    }
];

const SVG_ICONS = {
    sun: `<svg viewBox="0 0 48 48" fill="none">
        <circle cx="24" cy="24" r="10" fill="#F59E0B"/>
        <g stroke="#F59E0B" stroke-width="3" stroke-linecap="round">
            <path d="M24 5v4M24 39v4M9.15 9.15l2.83 2.83M36.02 36.02l2.83 2.83M5 24h4M39 24h4M9.15 38.85l2.83-2.83M36.02 11.98l2.83-2.83"/>
        </g>
    </svg>`,
    moon: `<svg viewBox="0 0 48 48" fill="none">
        <path d="M35.5 29.8A14 14 0 0 1 18.2 12.5a14.02 14.02 0 1 0 17.3 17.3Z" fill="#818CF8"/>
        <circle cx="34" cy="13" r="1.5" fill="#C7D2FE"/>
        <circle cx="39" cy="20" r="1" fill="#C7D2FE"/>
    </svg>`,
    partlyDay: `<svg viewBox="0 0 48 48" fill="none">
        <circle cx="19" cy="18" r="8" fill="#F59E0B"/>
        <g stroke="#F59E0B" stroke-width="2.5" stroke-linecap="round">
            <path d="M19 5v3M8.5 8.5l2.1 2.1M5 18h3M29.5 8.5l-2.1 2.1"/>
        </g>
        <path d="M16 36h18a7 7 0 0 0 .8-13.95A9.5 9.5 0 0 0 16.3 20a6.5 6.5 0 0 0-.3 16Z" fill="#94A3B8" fill-opacity="0.92"/>
    </svg>`,
    partlyNight: `<svg viewBox="0 0 48 48" fill="none">
        <path d="M26.5 19.8A9 9 0 0 1 15.2 8.5a9 9 0 1 0 11.3 11.3Z" fill="#818CF8"/>
        <path d="M15 37h19a7 7 0 0 0 .8-13.95A9.5 9.5 0 0 0 16.3 21a6.5 6.5 0 0 0-1.3 16Z" fill="#94A3B8" fill-opacity="0.92"/>
    </svg>`,
    cloud: `<svg viewBox="0 0 48 48" fill="none">
        <path d="M14 36h21a8 8 0 0 0 .9-15.95A11 11 0 0 0 14.6 17.5 7.5 7.5 0 0 0 14 36Z" fill="#94A3B8"/>
    </svg>`,
    rain: `<svg viewBox="0 0 48 48" fill="none">
        <path d="M14 30h20a7.5 7.5 0 0 0 .8-14.95A10.5 10.5 0 0 0 14.6 13a7 7 0 0 0-.6 17Z" fill="#64748B"/>
        <g stroke="#38BDF8" stroke-width="2.8" stroke-linecap="round">
            <path d="M17 35l-2 6M25 35l-2 6M33 35l-2 6"/>
        </g>
    </svg>`,
    storm: `<svg viewBox="0 0 48 48" fill="none">
        <path d="M14 29h20a7.5 7.5 0 0 0 .8-14.95A10.5 10.5 0 0 0 14.6 12a7 7 0 0 0-.6 17Z" fill="#64748B"/>
        <path d="M25 28l-5 8h5l-2 7 8-10h-5l2-5Z" fill="#FBBF24"/>
    </svg>`,
    snow: `<svg viewBox="0 0 48 48" fill="none">
        <path d="M14 30h20a7.5 7.5 0 0 0 .8-14.95A10.5 10.5 0 0 0 14.6 13a7 7 0 0 0-.6 17Z" fill="#94A3B8"/>
        <g fill="#38BDF8">
            <circle cx="17" cy="37" r="2"/>
            <circle cx="24" cy="40" r="2"/>
            <circle cx="31" cy="37" r="2"/>
        </g>
    </svg>`,
    fog: `<svg viewBox="0 0 48 48" fill="none">
        <g stroke="#94A3B8" stroke-width="3.2" stroke-linecap="round">
            <path d="M10 18h28M14 25h24M10 32h22"/>
        </g>
    </svg>`
};

function describeWeatherCode(code, isDay = 1) {
    if (code === 0) {
        return {
            label: isDay ? 'Céu limpo' : 'Noite limpa',
            icon: isDay ? SVG_ICONS.sun : SVG_ICONS.moon,
            mood: isDay ? 'clear' : 'night'
        };
    }
    if (code === 1 || code === 2) {
        return {
            label: code === 1 ? 'Predomínio de sol' : 'Parcialmente nublado',
            icon: isDay ? SVG_ICONS.partlyDay : SVG_ICONS.partlyNight,
            mood: isDay ? 'clear' : 'night'
        };
    }
    if (code === 3) {
        return { label: 'Nublado', icon: SVG_ICONS.cloud, mood: 'clouds' };
    }
    if (code === 45 || code === 48) {
        return { label: 'Neblina', icon: SVG_ICONS.fog, mood: 'clouds' };
    }
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
        const heavy = code === 65 || code === 82;
        const drizzle = code >= 51 && code <= 57;
        return {
            label: drizzle ? 'Garoa' : heavy ? 'Chuva forte' : 'Chuva',
            icon: SVG_ICONS.rain,
            mood: 'rain'
        };
    }
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
        return { label: 'Neve', icon: SVG_ICONS.snow, mood: 'clouds' };
    }
    if (code >= 95) {
        return { label: 'Tempestade', icon: SVG_ICONS.storm, mood: 'storm' };
    }
    return { label: 'Tempo variável', icon: SVG_ICONS.cloud, mood: 'clouds' };
}

function buildFallbackForecast(base) {
    const offsets = [
        { max: 0, min: 0, code: base.code },
        { max: 1, min: 0, code: base.code === 0 ? 1 : base.code },
        { max: -1, min: -1, code: 2 },
        { max: -2, min: -1, code: 61 },
        { max: 1, min: 0, code: 1 }
    ];
    const now = new Date();
    return offsets.map((o, idx) => {
        const d = new Date(now);
        d.setDate(now.getDate() + idx + 1);
        return {
            date: d.toISOString().slice(0, 10),
            maxC: base.max + o.max,
            minC: base.min + o.min,
            code: o.code
        };
    });
}

function createSnapshotFromCapital(cap) {
    return {
        id: cap.id,
        name: cap.name,
        country: cap.country,
        timezone: cap.timezone,
        tempC: cap.fallback.temp,
        feelsC: cap.fallback.feels,
        maxC: cap.fallback.max,
        minC: cap.fallback.min,
        humidity: cap.fallback.humidity,
        windKmh: cap.fallback.wind,
        precipMm: cap.fallback.precip,
        code: cap.fallback.code,
        isDay: cap.fallback.isDay,
        daily: buildFallbackForecast(cap.fallback)
    };
}

/* Application State */
const state = {
    unit: localStorage.getItem('clima-unit') === 'F' ? 'F' : 'C',
    current: createSnapshotFromCapital(CAPITALS[0]),
    capitalsData: new Map(CAPITALS.map((c) => [c.id, { tempC: c.fallback.temp, code: c.fallback.code, isDay: c.fallback.isDay }])),
    isOffline: false
};

let activeController = null;
let transitionSeq = 0;
let clockInterval = null;

/* DOM Elements */
const els = {
    ambientGlow: document.getElementById('ambientGlow'),
    statusBadge: document.getElementById('statusBadge'),
    segmentedControl: document.querySelector('.segmented-control'),
    unitBtns: document.querySelectorAll('.segmented-btn'),
    themeToggle: document.getElementById('themeToggle'),
    searchForm: document.getElementById('searchForm'),
    cityInput: document.getElementById('city'),
    clearSearch: document.getElementById('clearSearch'),
    searchBtn: document.getElementById('searchBtn'),
    searchError: document.getElementById('searchError'),
    weatherCard: document.getElementById('weatherCard'),
    weatherResult: document.getElementById('weatherResult'),
    cityName: document.getElementById('cityName'),
    countryName: document.getElementById('countryName'),
    localTime: document.getElementById('localTime'),
    conditionIconSm: document.getElementById('conditionIconSm'),
    conditionText: document.getElementById('conditionText'),
    tempValue: document.getElementById('tempValue'),
    tempMax: document.getElementById('tempMax'),
    tempMin: document.getElementById('tempMin'),
    heroIllustration: document.getElementById('heroIllustration'),
    feelsLike: document.getElementById('feelsLike'),
    humidityValue: document.getElementById('humidityValue'),
    windValue: document.getElementById('windValue'),
    precipValue: document.getElementById('precipValue'),
    forecastList: document.getElementById('forecastList'),
    capitalsList: document.getElementById('capitalsList'),
    srAnnouncer: document.getElementById('srAnnouncer')
};

/* Discrete display transition probe (Firefox allow-discrete fallback) */
let supportsDisplayTransition;
function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
        supportsDisplayTransition = false;
        return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
}

/* Temperature Formatting */
function formatTemp(celsius) {
    const val = state.unit === 'F' ? Math.round((celsius * 9) / 5 + 32) : Math.round(celsius);
    return `${val}°`;
}

/* Accessible Error Sync */
function setInputAriaError(isInvalid, message = '') {
    els.cityInput.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
    if (isInvalid) {
        els.cityInput.setAttribute('aria-describedby', 'searchError');
        els.searchError.textContent = message;
        els.searchError.removeAttribute('data-closing');
        els.searchError.hidden = false;
        els.srAnnouncer.textContent = '';
        setTimeout(() => {
            els.srAnnouncer.textContent = message;
        }, 120);
    } else {
        els.cityInput.removeAttribute('aria-describedby');
        hideErrorBanner();
    }
}

async function hideErrorBanner() {
    if (els.searchError.hidden) return;
    if (canTransitionDisplay()) {
        els.searchError.hidden = true;
        return;
    }
    els.searchError.setAttribute('data-closing', '');
    const anims = els.searchError.getAnimations();
    if (anims.length > 0) {
        await Promise.race([
            Promise.allSettled(anims.map((a) => a.finished)),
            new Promise((r) => setTimeout(r, 300))
        ]);
    }
    if (els.searchError.hasAttribute('data-closing')) {
        els.searchError.removeAttribute('data-closing');
        els.searchError.hidden = true;
    }
}

/* Local Time Formatter */
function updateLocalClock() {
    const tz = state.current?.timezone || 'America/Sao_Paulo';
    try {
        const now = new Date();
        const formatter = new Intl.DateTimeFormat('pt-BR', {
            timeZone: tz,
            weekday: 'short',
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        });
        const formatted = formatter.format(now).replace('.', '');
        els.localTime.textContent = `${formatted.charAt(0).toUpperCase() + formatted.slice(1)} · Horário local`;
    } catch {
        els.localTime.textContent = 'Horário local';
    }
}

/* Render Forecast Rows */
function renderForecast(daily) {
    if (!daily || daily.length === 0) {
        els.forecastList.innerHTML = '';
        return;
    }

    const globalMin = Math.min(...daily.map((d) => d.minC));
    const globalMax = Math.max(...daily.map((d) => d.maxC));
    const span = Math.max(globalMax - globalMin, 1);

    els.forecastList.innerHTML = daily
        .map((day, index) => {
            const dateObj = new Date(`${day.date}T12:00:00`);
            const dayLabel =
                index === 0
                    ? 'Amanhã'
                    : new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })
                          .format(dateObj)
                          .replace('.', '');
            const capitalizedDay = dayLabel.charAt(0).toUpperCase() + dayLabel.slice(1);
            const info = describeWeatherCode(day.code, 1);
            const startPct = Math.max(0, Math.min(100, ((day.minC - globalMin) / span) * 100));
            const widthPct = Math.max(12, Math.min(100 - startPct, ((day.maxC - day.minC) / span) * 100));

            return `
                <div class="forecast-row">
                    <span class="forecast-day">${capitalizedDay}</span>
                    <span class="forecast-icon" aria-label="${info.label}" title="${info.label}">${info.icon}</span>
                    <div class="forecast-bars tabular">
                        <span class="forecast-min">${formatTemp(day.minC)}</span>
                        <div class="range-track" aria-hidden="true">
                            <div class="range-fill" style="inset-inline-start: ${startPct.toFixed(1)}%; inline-size: ${widthPct.toFixed(1)}%;"></div>
                        </div>
                        <span class="forecast-max">${formatTemp(day.maxC)}</span>
                    </div>
                </div>
            `;
        })
        .join('');
}

/* Render Capitals Sidebar */
function renderCapitals() {
    els.capitalsList.innerHTML = CAPITALS.map((cap) => {
        const snap = state.capitalsData.get(cap.id) || {
            tempC: cap.fallback.temp,
            code: cap.fallback.code,
            isDay: cap.fallback.isDay
        };
        const info = describeWeatherCode(snap.code, snap.isDay);
        const isActive = state.current?.id === cap.id;

        return `
            <div role="listitem">
                <button
                    type="button"
                    class="capital-btn"
                    data-capital-id="${cap.id}"
                    aria-current="${isActive ? 'true' : 'false'}"
                >
                    <span class="capital-info">
                        <span class="capital-city">${cap.name}</span>
                        <span class="capital-country">${cap.country}</span>
                    </span>
                    <span class="capital-weather">
                        <span class="capital-icon" aria-hidden="true">${info.icon}</span>
                        <span class="capital-temp tabular">${formatTemp(snap.tempC)}</span>
                    </span>
                </button>
            </div>
        `;
    }).join('');
}

/* Render Main Weather Card */
function renderCurrentWeather(data) {
    const info = describeWeatherCode(data.code, data.isDay);

    els.cityName.textContent = data.name;
    els.countryName.textContent = data.country || 'Mundo';
    els.conditionIconSm.innerHTML = info.icon;
    els.conditionText.textContent = info.label;
    els.tempValue.textContent = formatTemp(data.tempC);
    els.tempMax.textContent = formatTemp(data.maxC);
    els.tempMin.textContent = formatTemp(data.minC);
    els.heroIllustration.innerHTML = info.icon;

    els.feelsLike.textContent = formatTemp(data.feelsC);
    els.humidityValue.textContent = `${Math.round(data.humidity)}%`;
    els.windValue.textContent = `${Math.round(data.windKmh)} km/h`;
    els.precipValue.textContent = `${Number(data.precipMm).toFixed(data.precipMm > 0 ? 1 : 0)} mm`;

    els.ambientGlow.dataset.mood = info.mood;
    updateLocalClock();
    renderForecast(data.daily);
    renderCapitals();
}

/* Smooth Interruptible Weather Swap */
async function transitionToWeather(nextData, animate = true) {
    const seq = ++transitionSeq;
    state.current = nextData;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animate && !prefersReduced) {
        els.weatherResult.dataset.transitioning = 'true';
        await new Promise((r) => setTimeout(r, 115));
        if (seq !== transitionSeq) return;
    }

    renderCurrentWeather(nextData);
    delete els.weatherResult.dataset.transitioning;
}

/* Fetch Weather from Open-Meteo for Coordinates */
async function fetchForecastByCoords({ id, name, country, lat, lon, timezone }, signal) {
    const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min` +
        `&timezone=auto&forecast_days=6`;

    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();

    const cur = json.current;
    const daily = json.daily;
    const upcomingDays = [];

    if (daily?.time) {
        for (let i = 1; i < Math.min(daily.time.length, 6); i++) {
            upcomingDays.push({
                date: daily.time[i],
                maxC: daily.temperature_2m_max[i],
                minC: daily.temperature_2m_min[i],
                code: daily.weather_code[i]
            });
        }
    }

    const result = {
        id: id || `${name.toLowerCase()}-${lat.toFixed(2)}`,
        name,
        country,
        timezone: json.timezone || timezone || 'UTC',
        tempC: cur.temperature_2m,
        feelsC: cur.apparent_temperature,
        maxC: daily?.temperature_2m_max?.[0] ?? cur.temperature_2m,
        minC: daily?.temperature_2m_min?.[0] ?? cur.temperature_2m,
        humidity: cur.relative_humidity_2m,
        windKmh: cur.wind_speed_10m,
        precipMm: cur.precipitation ?? 0,
        code: cur.weather_code,
        isDay: cur.is_day,
        daily: upcomingDays
    };

    if (id && state.capitalsData.has(id)) {
        state.capitalsData.set(id, {
            tempC: result.tempC,
            code: result.code,
            isDay: result.isDay
        });
    }

    setOnlineStatus(true);
    return result;
}

function setOnlineStatus(online) {
    state.isOffline = !online;
    if (online) {
        els.statusBadge.textContent = 'Tempo real';
        delete els.statusBadge.dataset.offline;
    } else {
        els.statusBadge.textContent = 'Modo demonstrativo';
        els.statusBadge.dataset.offline = 'true';
    }
}

function setLoading(isLoading) {
    els.searchBtn.dataset.loading = isLoading ? 'true' : 'false';
    els.weatherCard.setAttribute('aria-busy', isLoading ? 'true' : 'false');
}

/* Normalize string for accent-insensitive local matching */
function normalizeText(str) {
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
}

/* Search City Handler (Exposed globally as getWeather for backwards compatibility) */
async function getWeather(customQuery) {
    const rawQuery = typeof customQuery === 'string' ? customQuery : els.cityInput.value;
    const query = rawQuery.trim();

    if (!query) {
        setInputAriaError(true, 'Digite o nome de uma cidade para buscar.');
        els.cityInput.focus();
        return;
    }

    setInputAriaError(false);

    if (activeController) activeController.abort();
    activeController = new AbortController();
    const { signal } = activeController;

    setLoading(true);

    try {
        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=pt&format=json`;
        const geoRes = await fetch(geoUrl, { signal });
        if (!geoRes.ok) throw new Error('Falha na geocodificação');
        const geoJson = await geoRes.json();

        if (!geoJson.results || geoJson.results.length === 0) {
            setLoading(false);
            setInputAriaError(true, `Não encontramos "${query}". Verifique a grafia e tente novamente.`);
            els.cityInput.focus();
            return;
        }

        const place = geoJson.results[0];
        const matchedCap = CAPITALS.find(
            (c) => normalizeText(c.name) === normalizeText(place.name)
        );

        const weather = await fetchForecastByCoords(
            {
                id: matchedCap?.id || null,
                name: place.name,
                country: place.country || place.admin1 || '',
                lat: place.latitude,
                lon: place.longitude,
                timezone: place.timezone
            },
            signal
        );

        setLoading(false);
        await transitionToWeather(weather, true);
    } catch (err) {
        if (err.name === 'AbortError') return;
        setLoading(false);

        // Offline graceful fallback if query matches one of our known capitals
        const localCap = CAPITALS.find((c) => normalizeText(c.name).includes(normalizeText(query)));
        if (localCap) {
            setOnlineStatus(false);
            await transitionToWeather(createSnapshotFromCapital(localCap), true);
            return;
        }

        setInputAriaError(
            true,
            'Sem conexão com o serviço meteorológico no momento. Selecione uma capital ao lado ou tente novamente.'
        );
    }
}

/* Select Capital Directly */
async function selectCapital(capitalId) {
    const cap = CAPITALS.find((c) => c.id === capitalId);
    if (!cap) return;

    setInputAriaError(false);

    if (activeController) activeController.abort();
    activeController = new AbortController();
    const { signal } = activeController;

    setLoading(true);
    try {
        const weather = await fetchForecastByCoords(cap, signal);
        setLoading(false);
        await transitionToWeather(weather, true);
    } catch (err) {
        if (err.name === 'AbortError') return;
        setLoading(false);
        setOnlineStatus(false);
        await transitionToWeather(createSnapshotFromCapital(cap), true);
    }
}

/* Batch Hydrate All 10 Capitals in One Request */
async function hydrateAllCapitals() {
    const lats = CAPITALS.map((c) => c.lat).join(',');
    const lons = CAPITALS.map((c) => c.lon).join(',');
    const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
        `&current=temperature_2m,weather_code,is_day&timezone=auto`;

    try {
        const res = await fetch(url);
        if (!res.ok) return;
        const list = await res.json();
        if (!Array.isArray(list)) return;

        list.forEach((item, idx) => {
            const cap = CAPITALS[idx];
            if (cap && item?.current) {
                state.capitalsData.set(cap.id, {
                    tempC: item.current.temperature_2m,
                    code: item.current.weather_code,
                    isDay: item.current.is_day
                });
            }
        });
        setOnlineStatus(true);
        renderCapitals();
    } catch {
        // Silent fallback keeps initial snapshot temperatures
    }
}

/* Unit Segmented Toggle (°C / °F) */
function setUnit(nextUnit) {
    if (nextUnit !== 'C' && nextUnit !== 'F') return;
    if (state.unit === nextUnit) return;

    state.unit = nextUnit;
    localStorage.setItem('clima-unit', nextUnit);
    syncUnitUI();
    renderCurrentWeather(state.current);
}

function syncUnitUI() {
    els.segmentedControl.dataset.active = state.unit;
    els.unitBtns.forEach((btn) => {
        const active = btn.dataset.unit === state.unit;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
}

/* Theme Management (System-aware + Manual Override + Mobile Status Bar Sync) */
function syncMetaThemeColor() {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const currentAttr = document.documentElement.dataset.theme;
    const isDark = currentAttr === 'dark' || (!currentAttr && mq.matches);
    const hex = isDark ? '#0b0d11' : '#f6f7f9';

    const lightMeta = document.getElementById('themeColorLight');
    const darkMeta = document.getElementById('themeColorDark');
    if (currentAttr === 'light' || currentAttr === 'dark') {
        lightMeta?.removeAttribute('media');
        if (lightMeta) lightMeta.content = hex;
        if (darkMeta) darkMeta.content = hex;
    } else {
        lightMeta?.setAttribute('media', '(prefers-color-scheme: light)');
        if (lightMeta) lightMeta.content = '#f6f7f9';
        if (darkMeta) darkMeta.content = '#0b0d11';
    }
}

function initTheme() {
    const saved = localStorage.getItem('clima-theme');
    if (saved === 'light' || saved === 'dark') {
        document.documentElement.dataset.theme = saved;
    }
    syncMetaThemeColor();

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => {
        if (!localStorage.getItem('clima-theme')) {
            delete document.documentElement.dataset.theme;
            syncMetaThemeColor();
        }
    });

    els.themeToggle.addEventListener('click', () => {
        const currentAttr = document.documentElement.dataset.theme;
        const isCurrentlyDark =
            currentAttr === 'dark' || (!currentAttr && mq.matches);
        const nextTheme = isCurrentlyDark ? 'light' : 'dark';
        document.documentElement.dataset.theme = nextTheme;
        localStorage.setItem('clima-theme', nextTheme);
        syncMetaThemeColor();
    });
}

/* Event Listeners & Initialization */
function init() {
    initTheme();
    syncUnitUI();

    // Instant 0ms first render with São Paulo snapshot, then live hydration
    renderCurrentWeather(state.current);

    els.unitBtns.forEach((btn) => {
        btn.addEventListener('click', () => setUnit(btn.dataset.unit));
    });

    els.searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        getWeather();
    });

    els.cityInput.addEventListener('input', () => {
        els.clearSearch.hidden = els.cityInput.value.length === 0;
        if (els.cityInput.getAttribute('aria-invalid') === 'true') {
            setInputAriaError(false);
        }
    });

    els.clearSearch.addEventListener('click', () => {
        els.cityInput.value = '';
        els.clearSearch.hidden = true;
        setInputAriaError(false);
        els.cityInput.focus();
    });

    els.capitalsList.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-capital-id]');
        if (!btn) return;
        selectCapital(btn.dataset.capitalId);
    });

    // Live data hydration
    selectCapital(CAPITALS[0].id);
    hydrateAllCapitals();

    if (clockInterval) clearInterval(clockInterval);
    clockInterval = setInterval(updateLocalClock, 30000);
}

window.getWeather = getWeather;
init();


/* ==========================================================================
   AI Weather Agent Client — Streaming NDJSON + Tool Call Micro-Pills
   ========================================================================== */

const agentUi = {
    triggerBtn: document.getElementById('agentTriggerBtn'),
    drawer: document.getElementById('agentDrawer'),
    closeBtn: document.getElementById('closeAgentBtn'),
    modeLabel: document.getElementById('agentModeLabel'),
    thread: document.getElementById('chatThread'),
    welcome: document.getElementById('chatWelcome'),
    promptChips: document.getElementById('promptChips'),
    form: document.getElementById('chatForm'),
    input: document.getElementById('chatInput'),
    sendBtn: document.getElementById('chatSendBtn')
};

const chatState = {
    messages: [],
    streaming: false,
    controller: null
};

function escapeHtml(raw) {
    return String(raw)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function renderSafeMarkdown(text) {
    const escaped = escapeHtml(text);
    const formattedInline = (str) =>
        str
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.+?)\*/g, '<em>$1</em>');

    const lines = escaped.split('\n');
    const blocks = [];
    let listItems = [];

    const flushList = () => {
        if (listItems.length > 0) {
            blocks.push(`<ul>${listItems.map((li) => `<li>${li}</li>`).join('')}</ul>`);
            listItems = [];
        }
    };

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
            flushList();
            continue;
        }
        const bulletMatch = line.match(/^(?:[•\-*])\s+(.+)$/);
        if (bulletMatch) {
            listItems.push(formattedInline(bulletMatch[1]));
        } else {
            flushList();
            blocks.push(`<p>${formattedInline(line)}</p>`);
        }
    }
    flushList();

    return blocks.join('') || '<p>...</p>';
}

function openAgentDrawer() {
    if (!agentUi.drawer || agentUi.drawer.open) return;
    agentUi.drawer.removeAttribute('data-closing');
    agentUi.drawer.showModal();
    setTimeout(() => agentUi.input?.focus(), 60);
}

async function closeAgentDrawer() {
    if (!agentUi.drawer || !agentUi.drawer.open) return;
    if (canTransitionDisplay()) {
        agentUi.drawer.close();
        return;
    }
    agentUi.drawer.setAttribute('data-closing', '');
    const anims = agentUi.drawer.getAnimations();
    if (anims.length > 0) {
        await Promise.race([
            Promise.allSettled(anims.map((a) => a.finished)),
            new Promise((r) => setTimeout(r, 320))
        ]);
    }
    agentUi.drawer.removeAttribute('data-closing');
    agentUi.drawer.close();
}

function setAgentStreaming(active) {
    chatState.streaming = active;
    if (!agentUi.sendBtn) return;
    agentUi.sendBtn.dataset.streaming = active ? 'true' : 'false';
    agentUi.sendBtn.setAttribute(
        'aria-label',
        active ? 'Interromper resposta' : 'Enviar pergunta'
    );
}

function scrollThreadToBottom() {
    if (!agentUi.thread) return;
    agentUi.thread.scrollTop = agentUi.thread.scrollHeight;
}

function appendUserMessageEl(text) {
    if (agentUi.welcome) agentUi.welcome.hidden = true;
    const wrapper = document.createElement('div');
    wrapper.className = 'chat-msg chat-msg-user';
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = text;
    wrapper.appendChild(bubble);
    agentUi.thread.appendChild(wrapper);
    scrollThreadToBottom();
}

function createAssistantTurnEl() {
    const wrapper = document.createElement('div');
    wrapper.className = 'chat-msg chat-msg-assistant';

    const pillsContainer = document.createElement('div');
    pillsContainer.className = 'tool-pills';

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.hidden = true;

    wrapper.appendChild(pillsContainer);
    wrapper.appendChild(bubble);
    agentUi.thread.appendChild(wrapper);
    scrollThreadToBottom();

    const pillMap = new Map();

    return {
        addToolStart(id, label) {
            const pill = document.createElement('div');
            pill.className = 'tool-pill';
            pill.dataset.status = 'running';
            const dot = document.createElement('span');
            dot.className = 'tool-pill-dot';
            const span = document.createElement('span');
            span.textContent = label;
            pill.append(dot, span);
            pillsContainer.appendChild(pill);
            pillMap.set(id || label, { pill, span });
            scrollThreadToBottom();
        },
        finishTool(id, ok, summary) {
            const entry =
                pillMap.get(id) || [...pillMap.values()].at(-1);
            if (!entry) return;
            entry.pill.dataset.status = ok ? 'done' : 'error';
            if (summary) entry.span.textContent = summary;
            scrollThreadToBottom();
        },
        setText(markdownText) {
            bubble.hidden = false;
            bubble.innerHTML = renderSafeMarkdown(markdownText);
            scrollThreadToBottom();
        }
    };
}

async function sendAgentMessage(rawPrompt) {
    const prompt = rawPrompt.trim();
    if (!prompt || chatState.streaming) return;

    agentUi.input.value = '';
    appendUserMessageEl(prompt);
    chatState.messages.push({ role: 'user', content: prompt });

    const turnUi = createAssistantTurnEl();
    const controller = new AbortController();
    chatState.controller = controller;
    setAgentStreaming(true);

    let fullAssistantText = '';

    try {
        const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                messages: chatState.messages,
                context: {
                    city: state.current?.name || 'São Paulo',
                    country: state.current?.country || 'Brasil',
                    unit: state.unit
                }
            }),
            signal: controller.signal
        });

        if (!res.ok || !res.body) {
            throw new Error(`HTTP ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
                if (!line.trim()) continue;
                let evt;
                try {
                    evt = JSON.parse(line);
                } catch {
                    continue;
                }

                if (evt.type === 'tool-start') {
                    turnUi.addToolStart(evt.toolCallId || evt.toolName, evt.label);
                } else if (evt.type === 'tool-end') {
                    turnUi.finishTool(evt.toolCallId || evt.toolName, evt.ok, evt.summary);
                } else if (evt.type === 'text-delta') {
                    fullAssistantText += evt.text;
                    turnUi.setText(fullAssistantText);
                } else if (evt.type === 'error') {
                    fullAssistantText = evt.message || 'Erro ao consultar o assistente.';
                    turnUi.setText(fullAssistantText);
                } else if (evt.type === 'done' && agentUi.modeLabel) {
                    agentUi.modeLabel.textContent =
                        evt.mode === 'ai-gateway'
                            ? `Vercel AI SDK · ${evt.model}`
                            : 'Vercel AI SDK · Consultor Open-Meteo ao vivo';
                }
            }
        }

        if (fullAssistantText) {
            chatState.messages.push({ role: 'assistant', content: fullAssistantText });
        }
    } catch (err) {
        if (err.name === 'AbortError') {
            if (!fullAssistantText) {
                turnUi.setText('*Resposta interrompida.*');
            }
        } else {
            turnUi.setText(
                'O endpoint `/api/chat` não está ativo neste servidor estático. Rode via servidor Node/Vercel (`vercel dev`) para conversar com o Agente de Clima.'
            );
        }
    } finally {
        setAgentStreaming(false);
        chatState.controller = null;
    }
}

function initAgentDrawer() {
    if (!agentUi.drawer || !agentUi.triggerBtn) return;

    agentUi.triggerBtn.addEventListener('click', openAgentDrawer);
    agentUi.closeBtn?.addEventListener('click', closeAgentDrawer);

    // Light dismiss on backdrop click
    agentUi.drawer.addEventListener('click', (e) => {
        if (e.target === agentUi.drawer) {
            closeAgentDrawer();
        }
    });

    agentUi.promptChips?.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-prompt]');
        if (!chip) return;
        sendAgentMessage(chip.dataset.prompt);
    });

    agentUi.form?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (chatState.streaming && chatState.controller) {
            chatState.controller.abort();
            return;
        }
        sendAgentMessage(agentUi.input.value);
    });
}

initAgentDrawer();


/* ==========================================================================
   PWA Service Worker & Progressive Install Control
   - Uses Web Install API (navigator.install) when supported
   - Falls back to beforeinstallprompt in Chromium browsers
   - Stays hidden in standalone mode or browsers with their own native menu
   ========================================================================== */

function initPwa() {
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js').catch((err) => {
                console.warn('Service worker registration skipped:', err);
            });
        });
    }

    const installButton = document.getElementById('installAppBtn');
    const installStatus = document.getElementById('installStatus');
    if (!installButton || !installStatus) return;

    const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;
    if (isStandalone) return;

    const supportsWebInstall = typeof Navigator.prototype.install === 'function';
    let deferredInstallPrompt;

    if (supportsWebInstall) {
        installButton.hidden = false;
    }

    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        deferredInstallPrompt = event;
        if (!supportsWebInstall) {
            installButton.hidden = false;
        }
    });

    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = undefined;
        installStatus.textContent = 'Aplicativo Clima instalado.';
        if (document.activeElement === installButton) {
            installStatus.focus();
        }
        installButton.hidden = true;
    });

    installButton.addEventListener('click', async () => {
        if (installButton.getAttribute('aria-disabled') === 'true') {
            return;
        }
        installButton.setAttribute('aria-disabled', 'true');

        try {
            if (supportsWebInstall) {
                await navigator.install();
                installStatus.textContent = 'O aplicativo foi instalado ou aberto.';
                installStatus.focus();
                installButton.hidden = true;
            } else if (deferredInstallPrompt) {
                const promptEvent = deferredInstallPrompt;
                deferredInstallPrompt = undefined;
                await promptEvent.prompt();
                const { outcome } = await promptEvent.userChoice;
                installStatus.textContent =
                    outcome === 'accepted'
                        ? 'O aplicativo foi instalado.'
                        : 'Instalação cancelada.';
                if (!deferredInstallPrompt) {
                    installStatus.focus();
                    installButton.hidden = true;
                }
            }
        } catch (error) {
            if (error.name === 'AbortError') {
                installStatus.textContent = 'Instalação cancelada.';
            } else {
                installStatus.textContent = 'Não foi possível iniciar a instalação.';
                console.error(error);
            }
        } finally {
            installButton.removeAttribute('aria-disabled');
        }
    });
}

initPwa();
