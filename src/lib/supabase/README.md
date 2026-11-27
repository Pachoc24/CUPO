# Capa de Acciones y Servicios Supabase v2 — CUPO PUCP

Este directorio `/lib/supabase` contiene la implementación completa con el SDK de **Supabase v2 (`@supabase/supabase-js`)** para todas las acciones del sistema especificadas en [ESPECIFICACION_BACKEND.md](file:///c:/Users/USUARIO/Downloads/Lab07/docs/ESPECIFICACION_BACKEND.md) y basadas en el esquema [schema.sql](file:///c:/Users/USUARIO/Downloads/Lab07/sql/schema.sql).

---

## 📁 Estructura Modular por Entidad

```
lib/supabase/
├── client.ts           # Cliente Supabase v2, tipos Database completos y jerarquía de errores (AppError, QuotaExceededError, etc.)
├── usuarios.ts         # GET /usuarios/me, GET /usuarios/me/sanciones, GET /usuarios/me/cuota
├── cubiculos.ts        # GET /zonas/disponibilidad (Screen 01), GET /edificios/{id}/pisos/{id}/plano (Screen 02)
├── reservas.ts         # POST /reservas, GET /reservas/activa, DELETE /cancelar, POST /check-in-qr, POST /check-in-codigo, POST /liberar, GET /historial, GET /detalle-devolucion
├── grupos.ts           # POST /grupos/unirme (Screen 13/14)
├── notificaciones.ts   # POST /reservas/{id}/notificar-responsable, GET /notificaciones, PATCH /leer
├── workers.ts          # Cron jobs: tolerancia check-in, reinicios de cuota diaria/semanal, desbloqueo sanciones
└── index.ts            # Barrel export
```

---

## 📋 Matriz de Acciones, Validaciones y Estrategia de Ejecución

| Entidad | Endpoint / Acción | Validación Previa de Inputs | Manejo de Errores Esperados | ¿Edge Function / RPC o Cliente? |
| :--- | :--- | :--- | :--- | :--- |
| **Usuario** | `GET /usuarios/me` | Sesión activa con token JWT PUCP | `401 Unauthorized`<br>`404 NotFound` | **Basta con Cliente**: RLS asegura lectura de datos propios (`auth.uid() = id`). |
| **Usuario** | `GET /usuarios/me/sanciones` | Sesión activa | `401 Unauthorized`<br>`404 NotFound` | **Basta con Cliente**: Consulta directa filtrada a `faltas`. |
| **Cubiculo** | `GET /zonas/disponibilidad` | `fecha` (YYYY-MM-DD), `horaFin > horaInicio`, `personas` (2 a 4) | `400 BadRequest` | **Basta con Cliente**: Consulta relacional cruzada con cubículos libres. |
| **Cubiculo** | `GET /pisos/.../plano` | UUIDs válidos de `edificioId` y `pisoId`, fechas válidas | `400 BadRequest`<br>`404 NotFound` | **Basta con Cliente**: Mapea estados en plano (`libre`, `ocupado`, `reservado`, `revision`). |
| **Reserva** | `POST /reservas` | UUID cubículo, fecha no pasada, 2-4 personas, duración 60/120 min | `400 BadRequest`<br>`403 Forbidden` (sancionado)<br>`409 Conflict` (Screen 16)<br>`422 QuotaExceeded` (Screen 15) | **REQUIERE EDGE FUNCTION / RPC**: Transacción ACID con bloqueo pesimista `SELECT FOR UPDATE` para evitar double-booking y débito atómico de cuota. |
| **Reserva** | `GET /reservas/activa` | Sesión activa | `401 Unauthorized`<br>Retorna `tieneReservaActiva: false` si no hay | **Basta con Cliente**: Select relacional de reservas `CONFIRMADA` o `EN_USO`. |
| **Reserva** | `DELETE /reservas/{id}/cancelar` | `reservaId` UUID válido | `401 Unauthorized`<br>`403 Forbidden` (no titular)<br>`400 BadRequest` | **REQUIERE EDGE FUNCTION / RPC**: Reintegro íntegro del 100% a la cuota del usuario y registro contable inmutable. |
| **Reserva** | `POST /reservas/{id}/check-in-qr` | `reservaId` UUID, `qrToken` no vacío | `400 BadRequest` (QR otro cubículo -> Screen 17)<br>`410 Gone` (vencieron 10 min -> Screen 18) | **REQUIERE RPC ALMACENADA**: Valida ventana estricta de 10 min contra el reloj inmutable del servidor PostgreSQL. |
| **Reserva** | `POST /reservas/{id}/check-in-codigo-puerta` | `reservaId` UUID, `codigoPuerta` alfanumérico | `400 BadRequest` (código erróneo)<br>`410 Gone` (tolerancia expirada) | **REQUIERE RPC ALMACENADA**: Misma lógica del check-in presencial. |
| **Reserva** | `POST /reservas/{id}/pre-liberar-calculo` | `reservaId` UUID | `404 NotFound` | **Basta con Cliente**: Cálculo en milisegundos de `horaFinProgramada - now()`. |
| **Reserva** | `POST /reservas/{id}/liberar` | `reservaId` UUID | `401 Unauthorized`<br>`403 Forbidden` (acompañante -> Screen 19)<br>`400 BadRequest` | **REQUIERE RPC ALMACENADA**: Cálculo al minuto de horas restantes, restitución inmediata en cuotas y registro en `transacciones_cuota`. |
| **Reserva** | `GET /reservas/historial` | Paginación `page >= 1`, `limit <= 50` | `401 Unauthorized` | **Basta con Cliente**: Select paginado con `.range(from, to)`. |
| **Reserva** | `GET /reservas/{id}/detalle-devolucion` | `reservaId` UUID | `404 NotFound` | **Basta con Cliente**: Auditoría cronológica combinada con mantenimientos adyacentes. |
| **Grupo** | `POST /grupos/unirme` | PIN exactamente 4 dígitos (`^[0-9]{4}$`) | `400 BadRequest`<br>`404 NotFound` (PIN no existe/caducó)<br>`409 Conflict` (aforo 4 alcanzado) | **REQUIERE EDGE FUNCTION / RPC**: Validación atómica de aforo máximo (máximo 4 alumnos). |
| **Notificación** | `POST /reservas/{id}/notificar-responsable` | `reservaId` UUID, mensaje no vacío | `401 Unauthorized`<br>`404 NotFound` | **Basta con Cliente**: Insert directo en `notificaciones`. |
| **Workers** | `JOB /cron/verificar-tolerancia-checkin` | Ninguno (Automático cada 30-60 seg) | Log de auditoría | **REQUIERE SUPABASE EDGE FUNCTION / PG_CRON**: Tarea desatendida obligatoria del servidor. |
| **Workers** | `JOB /cron/reinicio-cuotas-diarias` | Ninguno (Medianoche) | Log de auditoría | **REQUIERE PG_CRON**: Reset `minutos_usados_hoy = 0`. |
| **Workers** | `JOB /cron/reinicio-cuotas-semanales` | Ninguno (Lunes 00:00) | Log de auditoría | **REQUIERE PG_CRON**: Reset `minutos_usados_semana = 0`. |
| **Workers** | `JOB /cron/desbloqueo-sanciones-expiradas` | Ninguno (Cada hora) | Log de auditoría | **REQUIERE PG_CRON**: Restaura a `ACTIVO` tras 7 días. |
