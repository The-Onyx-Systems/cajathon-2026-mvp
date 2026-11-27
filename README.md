# Trama · Inteligencia de redes

Prototipo web demostrativo para explorar relaciones de riesgo y revisar alertas con evidencia sintética. No usa datos reales de Caja Trujillo ni se conecta a sistemas institucionales.

## Ejecutar localmente

```bash
npm install
cp .env.example .env
# Opcional: agrega tu clave de OpenRouter a OPENROUTER_API_KEY en .env
npm run dev
```

La aplicación está disponible en la URL local que indique Vite. Sin una clave OpenRouter, el resumen de investigación usa un fallback determinista. La clave no se incluye en el bundle del navegador; solo la lee el middleware local de Vite. La compilación de producción no incluye ese endpoint y conserva el fallback local.

Variables opcionales:

- `OPENROUTER_API_KEY`: clave de OpenRouter para generar resúmenes de evidencia.
- `OPENROUTER_MODEL`: modelo de OpenRouter. Por defecto, `anthropic/claude-3.5-haiku`.

## Recorrido de la demostración

1. En **Resumen**, selecciona una alerta prioritaria o inicia una revisión.
2. En el expediente, explora el grafo, revisa evidencias y fuentes, prepara el resumen asistido y registra una decisión humana.
3. En **Validación**, compara un patrón de alta recurrencia con un vínculo legítimo contextualizado.
4. En **Configuración**, modifica ponderaciones o umbrales y guarda una versión. El puntaje de los casos sintéticos se recalcula con los parámetros guardados.
5. En **Cargar datos**, valida localmente estructura CSV o JSON. Esta acción no altera el dataset de demostración.

Las decisiones, el historial y los parámetros se guardan en `localStorage`. **Restaurar datos de demostración** vuelve a cargar los casos iniciales. Las métricas y los puntajes son ilustrativos y no representan resultados históricos ni criterios oficiales de la entidad.

## Comprobaciones

```bash
npm run typecheck
npm run build
```
