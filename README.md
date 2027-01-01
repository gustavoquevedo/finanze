# Finanzas y pisos

App personal de ingresos, gastos y rentabilidad de pisos alquilados. Ver [AGENTS.md](AGENTS.md).

```bash
npm install
npm run dev   # http://localhost:3000
npm test
```

Los datos se guardan en Supabase si están sus variables de entorno (ver [docs/supabase.md](docs/supabase.md)); sin ellas,
en el `localStorage` del navegador, con datos de prueba ficticios. Formato de las copias: [docs/importacion/FORMATO.md](docs/importacion/FORMATO.md).
