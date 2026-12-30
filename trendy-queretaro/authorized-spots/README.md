# 📸 Negocios y Restaurantes Autorizados (Trendy Querétaro)

Esta carpeta permite incluir **restaurantes, cafeterías, terrazas o negocios locales** en la programación automática usando **únicamente fotografías reales autorizadas por el negocio** (o tomadas por el equipo de Trendy Querétaro).

## Cómo agregar un negocio

1. Crea una subcarpeta con el nombre del lugar (sin espacios ni acentos), por ejemplo:
   `authorized-spots/cafe-breton/`
2. Coloca dentro **al menos 4 fotografías reales** en formato `.jpg`, `.jpeg` o `.png` (idealmente verticales o de alta resolución):
   - `01_fachada.jpg`
   - `02_ambiente.jpg`
   - `03_platillo.jpg`
   - `04_detalle.jpg`
3. Crea un archivo `info.json` dentro de esa carpeta con este formato:

```json
{
  "name": "Café Bretón",
  "zone": "Andador 5 de Mayo, Centro Histórico",
  "slots": [1, 2, 3, 6],
  "pillarHint": "Bistró francés en el Centro, patio colonial, croque monsieur y café de especialidad"
}
```

Los turnos (`slots`) disponibles son:
- `1`: 06:00 AM | `2`: 08:00 AM | `3`: 10:00 AM | `4`: 12:00 PM
- `5`: 02:00 PM | `6`: 04:00 PM | `7`: 06:00 PM | `8`: 08:00 PM | `9`: 10:00 PM

En cuanto agregues una carpeta válida, el sistema automático la detectará e integrará en la rotación usando **exclusivamente sus fotos reales**.
