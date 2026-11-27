# Trama · Inteligencia de redes

Prototipo web demostrativo para explorar relaciones de riesgo y revisar alertas con evidencia sintética. No usa datos reales de Caja Trujillo ni se conecta a sistemas institucionales.

## Ejecutar localmente

El proyecto usa **pnpm** como gestor de paquetes.

```bash
pnpm install
cp .env.example .env
# Opcional: agrega tu clave de OpenRouter a OPENROUTER_API_KEY en .env
pnpm dev
```

La aplicación está disponible en la URL local que indique Vite. Sin una clave OpenRouter, el resumen de investigación usa un fallback determinista. La clave no se incluye en el bundle del navegador; solo la lee el middleware local de Vite. La compilación de producción no incluye ese endpoint y conserva el fallback local.

Variables opcionales:

- `OPENROUTER_API_KEY`: clave de OpenRouter para generar resúmenes de evidencia.
- `OPENROUTER_MODEL`: modelo de OpenRouter. Por defecto, `anthropic/claude-3.5-haiku`.

## Recorrido de la demostración

1. En **Red global**, explora la red completa de Caja Trujillo: zoom con la rueda, desplazamiento arrastrando el lienzo y nodos arrastrables. Filtra por caso para ver su subconjunto o busca cualquier entidad.
2. Al seleccionar una entidad o relación, el panel lateral muestra sus atributos, actividad e historial temporal, relaciones con dirección y confianza, y los casos vinculados.
3. En **Casos**, abre un caso: su grafo, alertas con las relaciones que las motivaron, evidencia, línea de tiempo, resumen asistido y decisiones humanas en una sola pantalla.
4. En **Alertas**, revisa el feed de detección automática; cada alerta indica qué conexiones la generaron y abre el caso correspondiente.
5. En **Validación**, compara un patrón de alta recurrencia con un vínculo legítimo contextualizado.
6. En **Configuración**, modifica ponderaciones o umbrales, revisa el impacto antes de activar y guarda una versión con justificación. El puntaje de los casos sintéticos se recalcula con los parámetros guardados.
7. En **Cargar datos**, valida localmente estructura CSV o JSON. Esta acción no altera la red de demostración.

Las decisiones, el historial y los parámetros se guardan en `localStorage`. **Restaurar datos de demostración** (en Configuración) vuelve a cargar los casos iniciales. La red global, las entidades y sus relaciones son sintéticas; las métricas y los puntajes son ilustrativos y no representan resultados históricos ni criterios oficiales de la entidad.

## Comprobaciones

```bash
pnpm run typecheck
pnpm run build
```
