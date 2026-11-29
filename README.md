# PRANA AI — Urban Air Intelligence & Family Protection

PRANA AI helps people understand local air quality, create practical household action plans, explore hourly AQI forecasts, and estimate the emissions impact of shared commuting.

## Features

- Live air-quality readings (European AQI, US AQI, PM2.5, PM10, NO₂ and ozone) from Open-Meteo when available.
- City search using Open-Meteo Geocoding.
- Hourly forecast visualization with a clear model-estimate disclaimer.
- Household-aware action planner and conversational assistant.
- Optional Google Gemini integration. The app falls back to built-in safety guidance if no key is configured or the AI service is unavailable.
- What-if carpool emissions calculator with visible assumptions.
- Local clean-air missions and a demo score stored in the browser.
- Responsive, keyboard-friendly interface and reduced-motion support.

## Requirements

- Node.js 20.6 or newer.
- Internet connection for live data.
- Optional Gemini API key for Gemini-generated responses.

## Run locally

```bash
npm start
```

Open http://localhost:3000.

For development with automatic server restart:

```bash
npm run dev
```

## Optional Gemini setup

1. Copy `.env.example` to `.env`. The start scripts automatically load this file on supported Node.js versions.
2. Add your key to `GEMINI_API_KEY`.
3. Keep `.env` private. Never commit it to GitHub.
4. Start the server again.

The application does not require a Gemini key to run. Without it, the built-in safety-first guidance engine remains available.

## Test

```bash
npm test
```

## Data sources and limitations

- Air-quality readings and forecast: [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api).
- City search: [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api).
- Optional language model: Google Gemini API.

AQI scales differ between regions. PRANA displays both European AQI and US AQI when returned; the main tile prefers European AQI and falls back to US AQI. It does not convert one scale into the other. Forecast values are model estimates, not guarantees. Data availability and spatial resolution vary by location.

The impact calculator is an illustrative scenario, not a measured emissions reduction. It assumes 0.17 kg CO₂ per car-kilometre and compares one shared car against separate cars for the same commute. Real emissions vary by vehicle, fuel, occupancy, traffic and driving conditions.

PRANA AI provides general educational information, not medical advice, diagnosis or emergency guidance. Follow local public-health advisories and consult a qualified clinician for personal medical decisions.

## Architecture

- `server.js`: Node HTTP server, data proxy, geocoding, air-quality API, optional Gemini endpoint and fallback guidance.
- `public/index.html`: accessible semantic application structure.
- `public/styles.css`: responsive visual system.
- `public/app.js`: client-side state, rendering, planner, simulator and missions.
- `test/server.test.js`: basic endpoint and input-validation tests.

## Security notes

- Gemini API keys are read only by the server from environment variables.
- `.env` is excluded by `.gitignore`.
- API responses use JSON content types and no-store caching for API endpoints.
- User-provided city names are length-limited and encoded in query parameters.
- This is a demo application. Before production deployment, add rate limiting, structured logging, stronger request-body limits, monitoring, and an approved privacy policy.

## License

MIT — see `LICENSE`.
