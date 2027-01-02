# Finanzas y pisos

App web personal para controlar mis ingresos y gastos, la rentabilidad de los pisos que tengo alquilados y mis inversiones. Un único usuario (yo), uso sobre todo desde el móvil. Interfaz en español.

## Stack
- Next.js (App Router) + TypeScript estricto + Tailwind CSS
- Despliegue en Vercel (preview por PR, producción desde `master`)
- Datos: Supabase (Postgres + Auth con enlace mágico + RLS). Sin las variables `NEXT_PUBLIC_SUPABASE_*` la app usa `localStorage` (local y tests)
- Iconos: `lucide-react`, con catálogo propio en `lib/icons/`. Gráficos: SVG propio (`components/Donut.tsx`, `components/charts/`)
- Tests: Vitest para lógica de dominio (cálculos, recurrentes, resúmenes)

## Entornos
- Producción: https://finanze-weld.vercel.app (`master`).
- Preview: una URL por rama, `https://finanze-git-<rama>-gusk1.vercel.app`; Vercel la publica en el PR.
- Hay un solo proyecto de Supabase: salvo que se separen, preview y producción comparten datos reales. Configuración en `docs/supabase.md`.

## Comandos
- `npm run dev` · `npm run build` · `npm run lint` · `npm test` · `npm run demo:generate` (ficheros de `public/importacion/`)
- Antes de abrir un PR: lint, tests y build deben pasar.

## Arquitectura (regla principal)
- Toda lectura/escritura de datos pasa por la capa `lib/data/`. Los componentes NUNCA acceden a `localStorage` ni a Supabase directamente.
- `lib/data/repository.ts` define la interfaz (async). La lógica (validación, cascadas, generación) está en `lib/data/local.ts` y funciona sobre un almacén: `localStorage` o `supabase-store.ts`. El modo se elige en `lib/data/index.ts`.
- Un campo nuevo toca: `types.ts`, `supabase-rows.ts`, `migrateSnapshot` (`local.ts`), `import-check.ts`, `schema.sql`, una migración y `docs/importacion/FORMATO.md`.
- Los movimientos automáticos tienen id derivado del recurrente y la fecha (`stableId`), y `generated_until` se guarda después de ellos: así no se duplican ni se pierden con dos dispositivos.
- Los tipos del dominio viven en `lib/domain/types.ts` y reflejan el esquema SQL de `supabase/schema.sql`.
- La lógica de cálculo (rentabilidad, resúmenes, generación de recurrentes) va en `lib/domain/`, como funciones puras y con tests.

## Modelo de datos
- **Sección** (`Property` en el código): agrupa ingresos y gastos. `inmueble` (piso: dirección, fecha y precio de compra, gastos de compra, valor catastral, % de construcción; tiene Renta y activo) o `general` (oficina, coche…: solo nombre). Sin sección = «Personal».
- **Categoría**: id, nombre, tipo (`ingreso` | `gasto`), ámbito (`personal` | `piso`; las secciones generales usan cualquiera), si es deducible en la Renta, si «no es gasto» (capital de hipoteca), si cuenta en el límite de intereses + reparaciones, icono.
- **Movimiento**: id, fecha, importe, tipo (`ingreso` | `gasto`), categoría, sección (opcional), concepto, recurrente de origen (opcional), confirmado (los automáticos nacen pendientes y ya cuentan en los totales).
- **Recurrente**: id, concepto, importe, categoría, sección (opcional), posición dentro de la sección, frecuencia (mensual | trimestral | anual), día, fecha de inicio y de fin (opcional). Genera los movimientos de cada periodo; los movimientos generados se pueden editar.
- **Hipoteca**: cada cuota se guarda como dos movimientos, intereses y amortización de capital, porque solo los intereses son gasto deducible. El reparto se puede editar por mes. Es un recurrente de tipo `hipoteca` (sistema francés, TIN fijo) con ajustes según los datos del banco.
- **Activo**: fondo, ETF, efectivo o inmobiliario (se crea solo desde un inmueble), con tipo de activo opcional definido por mí y **valores por fecha** (valor, valor de compra, coste fiscal).
- **Cuenta**: un activo de efectivo. Cada sección puede tener una (`accountId`; la de Personal es el activo con `personalDefault`). Un recurrente sin cuenta usa la de su sección al generar; un movimiento guarda la suya y no cambia si luego cambia la de la sección.
- **Saldo estimado**: último saldo apuntado + ingresos − salidas desde entonces (incluido el capital de hipoteca y las transferencias). Se calcula en `lib/domain/accounts.ts`, no se guarda. Un saldo incluye los movimientos de su mismo día.
- **Transferencia**: id, fecha, importe, cuenta de origen, cuenta de destino, concepto. No es ingreso ni gasto.
- **Cartera**: agrupa activos y otras carteras; un activo puede estar en varias y cuenta una vez. Su histórico se calcula, no se guarda.

Categorías iniciales de pisos: Alquiler (ingreso), Intereses hipoteca, Amortización capital hipoteca (no es gasto), IBI, Comunidad, Seguro hogar, Seguro impago, Reparaciones y conservación, Suministros, Tasa de basuras, Gestoría, Otros.

## Funciones actuales
- **Finanzas:** Movimientos (con los previstos del mes en curso o de un mes futuro, calculados de los recurrentes y fuera de los totales reales), Recurrentes (por secciones plegables, con orden y totales), Transferencias, Secciones (con su cuenta), Resumen anual, Gasto estimado (ingresos − gastos − ahorro), Renta (orientativa: mostrar siempre que no sustituye a un asesor), Categorías.
- **Inversiones:** Carteras, Activos (con saldo estimado de las cuentas), Saldos del mes (con lo que no cuadra), Tipos de activo; gráficos de reparto y evolución.
- **Datos y copia:** exportar, importar (añadir o sustituir) y borrar todo escribiendo BORRAR.

Pendiente: hipotecas a tipo variable y amortizaciones anticipadas, base de datos de pruebas separada.

Fuera de alcance por ahora: importar CSV, multiusuario.

## Convenciones
- Importes siempre en céntimos (enteros). Formato `es-ES` con € solo al mostrar.
- Fechas en ISO (`YYYY-MM-DD`); zona horaria Europe/Madrid.
- Mobile-first: todo debe usarse cómodamente a 375px de ancho.
- Importes escritos: `parseEuros` acepta formato español e inglés (`102.219,00`, `102,219.00`).
- Componentes pequeños; sin librerías de UI pesadas. Antes de añadir una dependencia, justificarla en el PR.
- Código y nombres en inglés; textos de la interfaz en español.

## Seguridad y datos
- Nunca subir secretos al repo: usar variables de entorno (`.env.local` está en `.gitignore`; claves en Vercel).
- El repo no debe contener datos reales míos (copias exportadas, emails).
- Los datos de prueba (`lib/data/seed.ts`) deben ser ficticios.
- Login obligatorio y RLS en todas las tablas (cada fila con `user_id` = `auth.uid()`).

## Forma de trabajar
- Una tarea por PR, con descripción breve de qué cambia y cómo probarlo en la preview.
- Al entregar un cambio, dar siempre la URL para probarlo.
- Cambios de base de datos: migración numerada en `supabase/migrations/`. La ejecuto yo en Supabase antes de fusionar: avisar claramente y esperar mi confirmación.
- Fusionar solo cuando lo pida.
- Comprobar en el navegador a 375px lo que cambie en pantalla.
- Mantener este archivo al día cuando cambie algo de lo que describe.
- Si algo de este archivo es ambiguo, preguntar antes de inventar.
