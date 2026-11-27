# Argus · Inteligencia de redes

Plataforma web para explorar la red global de relaciones de la cartera de créditos, revisar alertas con evidencia trazable y coordinar la investigación asistida. Implementada con Vue 3, TypeScript y Vite.

> Nota de desarrollo: este repositorio es el prototipo para el hackathon de Caja Trujillo. Toda la información que muestra la aplicación proviene de un dataset sintético generado localmente; no se conecta a sistemas institucionales ni utiliza datos de clientes.

## Ejecutar localmente

El proyecto usa **pnpm** como gestor de paquetes.

```bash
pnpm install
cp .env.example .env
# Opcional: agrega tu clave de OpenRouter a OPENROUTER_API_KEY en .env
pnpm dev
```

La aplicación está disponible en la URL local que indique Vite. Al entrar, el pipeline de agentes arranca automáticamente y la red comienza a crecer: se incorporan entidades y relaciones de forma continua, el motor de reglas genera alertas y el supervisor revisa los casos resultantes. Sin una clave OpenRouter, el resumen de investigación usa un resumen local verificable. La clave no se incluye en el bundle del navegador; solo la lee el middleware local de Vite. La compilación de producción no incluye ese endpoint y conserva el resumen local.

Variables opcionales:

- `OPENROUTER_API_KEY`: clave de OpenRouter para generar resúmenes de evidencia.
- `OPENROUTER_MODEL`: modelo de OpenRouter. Por defecto, `anthropic/claude-3.5-haiku`.

## Recorrido de la aplicación

1. En **Red global**, explora la red completa: zoom con la rueda, desplazamiento arrastrando el lienzo y nodos arrastrables. Las áreas de color agrupan los casos y la cartera general; las insignias de advertencia marcan entidades y relaciones con alertas activas. Filtra por caso o busca cualquier entidad.
2. Al seleccionar una entidad o relación, el panel lateral muestra sus atributos, actividad e historial temporal, relaciones con dirección y confianza, y los casos vinculados.
3. En **Casos**, abre un caso: su grafo ocupa toda la pantalla y el riel lateral reúne alertas con sus desencadenantes, evidencia, línea de tiempo, clientes, decisión y resumen asistido en paneles compactos y colapsables.
4. En **Alertas**, revisa el feed de detección automática; cada alerta indica qué conexiones la generaron y abre el caso correspondiente.
5. En **En vivo**, observa el pipeline automatizado: los agentes incorporan datos, verifican fuentes, detectan relaciones sospechosas y generan alertas que se presentan al supervisor.
6. En **Validación**, calibra umbrales, revisa la salud de alertas y compara versiones de configuración.
7. En **Configuración**, gestiona criterios de puntaje, reglas de detección, agentes de IA, roles y auditoría.

Las decisiones, el historial y los parámetros se guardan en `localStorage`. **Restaurar red inicial** (en Configuración) vuelve a cargar los casos base y reinicia el pipeline.

## Comprobaciones

```bash
pnpm run typecheck
pnpm run build
```
