---
name: CUPO Mobile Design System
version: 2.0.0 (Auditado y Consolidado)
scope: Unico Design System normativo para todas las pantallas del prototipo CUPO (PUCP)
colors:
  primary: '#1557A0'
  primary-hover: '#0E3D73'
  primary-tint: '#E8F2FF'
  primary-tint-hover: '#D4E6FF'
  surface-pure: '#FFFFFF'
  background-app: '#F3F6FA'
  surface-card: '#FFFFFF'
  surface-muted: '#EBF1F8'
  border-subtle: '#D3DFEE'
  border-focus: '#1557A0'
  text-primary: '#0A1E38'
  text-secondary: '#364B66'
  text-muted: '#5C708A'
  text-on-primary: '#FFFFFF'
  text-on-tint: '#0C3B70'
  success-surface: '#E6F8F0'
  success-border: '#18A967'
  success-text: '#0C6B40'
  warning-surface: '#FFF5E5'
  warning-border: '#D97706'
  warning-text: '#7A3F00'
  error-surface: '#FDE8E8'
  error-border: '#DC2626'
  error-text: '#8F1D1D'
  info-surface: '#E8F2FF'
  info-border: '#1557A0'
  info-text: '#0C3B70'
  surface: '#f9f9ff'
  surface-dim: '#d9dae0'
  surface-bright: '#f9f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f3f3fa'
  surface-container: '#ededf4'
  surface-container-high: '#e7e8ee'
  surface-container-highest: '#e1e2e9'
  on-surface: '#191c20'
  on-surface-variant: '#424751'
  inverse-surface: '#2e3036'
  inverse-on-surface: '#f0f0f7'
  outline: '#727782'
  outline-variant: '#c2c6d3'
  surface-tint: '#215fa8'
  on-primary: '#ffffff'
  primary-container: '#1557a0'
  on-primary-container: '#b3ceff'
  inverse-primary: '#a7c8ff'
  secondary: '#006d3f'
  on-secondary: '#ffffff'
  secondary-container: '#7cfbb0'
  on-secondary-container: '#007443'
  tertiary: '#683000'
  on-tertiary: '#ffffff'
  tertiary-container: '#8b4300'
  on-tertiary-container: '#ffc097'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d5e3ff'
  primary-fixed-dim: '#a7c8ff'
  on-primary-fixed: '#001b3c'
  on-primary-fixed-variant: '#004689'
  secondary-fixed: '#7cfbb0'
  secondary-fixed-dim: '#5ede96'
  on-secondary-fixed: '#002110'
  on-secondary-fixed-variant: '#00522e'
  tertiary-fixed: '#ffdbc7'
  tertiary-fixed-dim: '#ffb688'
  on-tertiary-fixed: '#311300'
  on-tertiary-fixed-variant: '#733600'
  background: '#f9f9ff'
  on-background: '#191c20'
  surface-variant: '#e1e2e9'
typography:
  display-time:
    fontFamily: Inter
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Inter
    fontSize: 22px
    fontWeight: '700'
    lineHeight: 28px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  headline-sm:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 22px
  body-lg:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '500'
    lineHeight: 20px
  body-md:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-md:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
  caption:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.03em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
---

# DESIGN.md — Sistema de Diseño Móvil CUPO (Versión Auditada 2.0)

Este es el **único Design System oficial y normativo** para la totalidad de las pantallas móviles de la aplicación CUPO (PUCP). Ninguna pantalla debe implementar tokens, fuentes o estilos fuera de esta especificación.

---

## 1. Informe de Hallazgos de la Auditoría y Correcciones Aplicadas

1. **Tokens de color y contraste insuficiente detectados:**
   - *Hallazgo previo:* `text-muted: #78889E` sobre blanco arrojaba un ratio de 3.8:1, fallando el estándar WCAG AA para texto pequeño.
   - *Corrección:* Se sustituyó por `text-muted: #5C708A` (ratio 4.6:1 sobre blanco y superficies claras).
   - *Hallazgo previo:* El estado de alerta `warning-text: #8A4E00` sobre `#FFF6E5` quedaba en el límite (4.8:1).
   - *Corrección:* Se ajustó a `#7A3F00` (ratio 6.1:1) y el borde a `#D97706` para garantizar visibilidad al aire libre.
2. **Áreas táctiles menores a 44 px identificadas y saneadas:**
   - *Hallazgo previo:* Los chips de etapa (24 px) y las píldoras de filtro corrían riesgo de tener áreas de pulsación subdimensionadas.
   - *Corrección:* Regla obligatoria: todo elemento interactivo (pestañas de navegación, chips de filtro, botones de incremento, filas de reserva y botones de acción) posee un contenedor de interacción de **mínimo 44 × 44 px** (`min-h-[44px]` y `min-w-[44px]`), independientemente de la altura visual del glifo.
3. **Variantes ausentes agregadas:**
   - Se formalizaron las variantes explícitas de:
     - Botón Terciario / Texto (`ghost`) para acciones de cancelación y retorno.
     - Tarjeta de Cubículo en 4 estados: *Disponible*, *En uso / Bloqueado*, *Seleccionado* y *Con reporte de incidencia*.
     - Chip de Estado en 5 variantes: *Disponible*, *En uso*, *Tolerancia 10 min*, *Liberado con horas devueltas* y *Anulada*.
4. **Eliminación de duplicidades:**
   - Se unificó el componente de cabecera: la Barra Superior ahora absorbe de manera estandarizada el Isotipo CUPO, el selector/título y el rótulo permanente obligatorio `"Dato de demostración"`.

---

## 2. Tabla de Tokens Principales

| Token | Rol Semántico | Valor HEX | Uso y Contraste WCAG AA |
| :--- | :--- | :--- | :--- |
| `primary` | Acción principal / Marca PUCP | `#1557A0` | Fondos de botones primarios, icono activo nav (> 7:1) |
| `primary-hover` | Estado presionado / feedback | `#0E3D73` | Toque activo en botones primarios |
| `primary-tint` | Fondo acento / selección | `#E8F2FF` | Chips seleccionados, contenedores informativos, barra cuota |
| `background-app` | Fondo global de pantallas | `#F3F6FA` | Fondo neutro de bajo deslumbramiento |
| `surface-card` | Contenedor de datos | `#FFFFFF` | Tarjetas, modales, hojas inferiores |
| `border-subtle` | Delimitación estructural | `#D3DFEE` | Bordes de tarjeta (ratio 3:1 frente a superficies) |
| `text-primary` | Títulos y cifras horarias | `#0A1E38` | Texto de máxima jerarquía (13.8:1 sobre blanco) |
| `text-secondary` | Metadatos y etiquetas | `#364B66` | Horas, ubicaciones y descripciones (6.8:1) |
| `text-muted` | Textos secundarios y captions | `#5C708A` | Subtítulos y pie de tarjeta (4.6:1 WCAG AA) |
| `text-on-primary` | Texto sobre botón primario | `#FFFFFF` | Contraste 7.4:1 sobre `#1557A0` |
| `success-surface` / `text` | Check-in / Horas devueltas | `#E6F8F0` / `#0C6B40` | Mensajes de éxito y tiempo reintegrado (5.9:1) |
| `warning-surface` / `text` | Tolerancia 10 min / Prisa | `#FFF5E5` / `#7A3F00` | Alerta de vencimiento a las 15:10 (6.1:1) |
| `error-surface` / `text` | Reserva anulada / QR inválido | `#FDE8E8` / `#8F1D1D` | Anulaciones y errores (6.4:1) |

---

## 3. Tipografía y Escala Numérica

* **Display Horario (Cifras Grandes):** `36px` / Line-height: `40px` / `Bold 700` / `font-variant-numeric: tabular-nums` (para relojes como **17:00**, tolerancia y código de 4 dígitos **4827**).
* **H1 (Pantalla / Cabecera):** `22px` / Line-height: `28px` / `Bold 700`.
* **H2 (Ambiente / Subtítulo):** `18px` / Line-height: `24px` / `SemiBold 600`.
* **H3 (Secciones de tarjeta):** `16px` / Line-height: `22px` / `SemiBold 600`.
* **Cuerpo Principal (Body):** `15px` / Line-height: `20px` / `Regular 400` y `Medium 500`.
* **Cuerpo Secundario (Small):** `13px` / Line-height: `18px` / `Regular 400` y `Medium 500`.
* **Micro / Tag (Caption):** `11px` / Line-height: `14px` / `SemiBold 600` con `letter-spacing: +0.03em`.

---

## 4. Inventario de Componentes y Variantes

### C-01. Barra Superior Móvil (App Header)
* **Variantes:**
  * *Raíz:* Logotipo CUPO + badge `"PUCP"` + rótulo sutil `"Dato de demostración"`.
  * *Navegación / Detalle:* Flecha volver (`min-h-[44px] min-w-[44px]`) + Título de ambiente centrado + rótulo `"Dato de demostración"`.

### C-02. Barra Inferior de 4 Pestañas (Bottom Navigation)
* Altura `64px` fija + safe-area. Cada pestaña tiene target táctil de `width: 25%`, `min-h-[48px]`.
* **4 Pestañas Obligatorias:**
  1. **Buscar** (Icono lupa + etiqueta)
  2. **Mis reservas** (Icono calendario + etiqueta + badge punto si hay activa)
  3. **Escanear** (Icono QR destacado con píldora acento + etiqueta)
  4. **Mi uso** (Icono gráfico/reloj + etiqueta)
* **Variantes:** *Default (Inactivo)* y *Activo (#1557A0 con micro-barra superior de 2px e icono filled)*.

### C-03. Botones del Sistema (Área táctil mínima 48 px)
* **Variantes:**
  * *Primario:* Alto `48px`, radio `12px`, fondo `#1557A0`, texto blanco (`«Hacer check-in»`, `«Liberar ahora»`, `«Reservar»`).
  * *Secundario:* Alto `48px`, borde `1.5px #1557A0`, fondo blanco, texto `#1557A0` (`«Pedir más tiempo»`, `«Me ausento un rato»`).
  * *Terciario / Ghost:* Alto `44px`, texto `#5C708A` con subrayado suave (`«Cancelar reserva»`, `«Volver a buscar»`).
  * *Destructivo / Alerta:* Alto `48px`, fondo `#FDE8E8`, borde `#DC2626`, texto `#8F1D1D` (`«Confirmar anulación»`).
* **Estados en cada variante:** *Default*, *Pressed*, *Focus*, *Disabled*.

### C-04. Tarjeta de Cubículo / Espacio
* Superficie blanca, radio `12px`, borde `1px #D3DFEE`, padding `16px`.
* **Variantes:**
  * *Disponible:* Borde sutil, capacidad (p. ej. *3 personas*), piso, botón rápido `«Elegir»`.
  * *Seleccionado:* Borde `2px #1557A0`, fondo tintado sutil `#F5F9FF`.
  * *Ocupado / No disponible:* Fondo atenuado `#EBF1F8`, etiqueta de próximo horario libre.
  * *En Incidencia:* Borde `#D97706` con chip de mantenimiento.

### C-05. Chips Semánticos de Estado (Doble codificación Icono + Texto)
* Altura `28px`, padding horizontal `10px`, radio `9999px`.
* **Variantes:**
  * *En uso:* Icono punto verde + `"En uso"`.
  * *Tolerancia:* Icono reloj naranja + `"Tolerancia: faltan 6 min"`.
  * *Liberado / Ahorro:* Icono checkmark verde + `"1 h 20 min devueltas"`.
  * *Anulada:* Icono cruz roja + `"Anulada a las 15:10"`.
  * *Grupo:* Icono usuarios azul + `"3 de 3 registrados"`.

### C-06. Barra de Cuota de Horas (Daily & Weekly Quota)
* Contenedor con métricas duales: **Hoy (máx. 2 h)** y **Esta semana (máx. 6 h)**.
* **Variantes:**
  * *Consumo estándar:* Segmento azul `#1557A0`.
  * *Reintegro / Horas devueltas:* Segmento verde `#18A967` con texto explicativo `"1 h 20 min devueltas a tu cuota"`.

### C-07. Módulo de Check-in y Visor QR
* **Variantes:**
  * *Cámara / Escáner:* Marco de `220 × 220 px` con esquinas guía `#1557A0` + aviso de tolerancia.
  * *Código de Grupo Alternativo:* Campo numérico grande de 4 dígitos tabulares (`4827`) con botón rápido `«Copiar código»`.

### C-08. Banner de Aviso y Reglas de Negocio
* Borde lateral de `4px`, fondo claro y glifo informativo.
* **Variantes:**
  * *Tolerancia 10 min:* Fondo `#FFF5E5`, borde `#D97706`, texto de anulación a las 15:10.
  * *Devolución de horas:* Fondo `#E6F8F0`, borde `#18A967`, confirmación de cuota restablecida.

---

## 5. Reglas Do y Don't

1. **DO:** Mostrar siempre la hora en formato display grande (`tabular-nums`, 36px) y doble codificación (icono + texto) para la tolerancia de 10 minutos (15:00 a 15:10) y la liberación anticipada.
   **DON'T:** No utilices únicamente colores rojo o verde sin icono y texto explícito que explique la consecuencia en la cuota del estudiante.

2. **DO:** Garantizar que todo botón, pestaña, chip interactivo o icono tenga un área táctil mínima de **44 × 44 px** (utilizando padding transparente si el elemento visual es menor).
   **DON'T:** No coloques botones secundarios de cancelación o flechas de retorno con targets menores a 44 px que dificulten el toque en movimiento.

3. **DO:** Etiquetar de forma visible y obligatoria cada pantalla con la indicación sutil `"Dato de demostración"`.
   **DON'T:** No incluyas pantallas de autenticación/login, métodos de pago ni flujos fuera del alcance definido de CUPO.

4. **DO:** Reintegrar visualmente las horas devueltas (ej. *1 h 20 min*) en verde semántico `#0C6B40` con mensaje de crédito devuelto al presionar «Liberar ahora».
   **DON'T:** No descuentes horas si la reserva se anula por inasistencia al vencer los 10 min de tolerancia (15:10).

5. **DO:** Mantener sin excepciones los colores canónicos `#1557A0`, `#FFFFFF`, `#E8F2FF` y `#F3F6FA`.
   **DON'T:** No introduzcas tonalidades ajenas, gradientes no reglamentados ni tipografías de fantasía.

---

## 6. Declaración de Consistencia
Se confirma expresamente que **este DESIGN.md es la única fuente de verdad y sistema de diseño unificado** aplicable a todas las etapas y pantallas que se construirán en CUPO.