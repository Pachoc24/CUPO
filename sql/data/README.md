# Datos de Prueba y Scripts de Semilla — CUPO PUCP

Este directorio contiene los scripts SQL para sembrar (`seed_data.sql`) y resetear (`reset_data.sql`) la información de prueba en la base de datos Supabase (PostgreSQL 14+), alineados al documento [ESPECIFICACION_BACKEND.md](file:///c:/Users/USUARIO/Downloads/Lab07/docs/ESPECIFICACION_BACKEND.md) y al esquema [schema.sql](file:///c:/Users/USUARIO/Downloads/Lab07/sql/schema.sql).

---

## 📦 Contenido del Directorio

| Archivo | Propósito |
| :--- | :--- |
| [`seed_data.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/data/seed_data.sql) | Inserción determinista con UUIDs fijos de más de 75 registros en total (mínimo 5 registros por tabla), cubriendo todos los casos edge y pantallas del flujo. |
| [`reset_data.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/data/reset_data.sql) | Limpieza completa y reseteo de todas las tablas con `TRUNCATE ... CASCADE` (o `DELETE FROM`), sin borrar las tablas ni la estructura DDL. |

---

## 👥 Usuarios de Prueba Simulados

Para pruebas funcionales y de autenticación institucional en Supabase:

| Usuario | Código PUCP | Correo PUCP | Rol | Estado Sanción | Password de Prueba | Perfil de Negocio |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **María Rosas** | `20201234` | `mrosass@pucp.edu.pe` | `ESTUDIANTE` | `ACTIVO` | `PucpPassword2026!` | **Titular demo**: Tiene 1 falta previa en ciclo (Screen 11). Saldo: 1h 20m libre hoy (40m usados tras liberar C4). |
| **Juan Carlos Pérez** | `20215678` | `juan.perez@pucp.edu.pe` | `ESTUDIANTE` | `ACTIVO` | `PucpPassword2026!` | **Acompañante**: Se une con PIN `4827` a C4 (Screen 13/14). No gasta su cuota personal. |
| **Andrea Lucía Castro** | `20229012` | `andrea.castro@pucp.edu.pe` | `ESTUDIANTE` | `ACTIVO` | `PucpPassword2026!` | **Saldo bajo (Screen 15)**: Usó 60 min hoy, le queda 1h. Al intentar pedir 2h se dispara el caso alterno de degradación elegante. |
| **Carlos Alberto Mendoza** | `20193456` | `carlos.mendoza@pucp.edu.pe` | `ESTUDIANTE` | `BLOQUEADO_TEMPORAL` | `PucpPassword2026!` | **Suspendido por 7 días**: Incurrió en su 3ra falta consecutiva (BR-03). No puede reservar (HTTP 403). |
| **Valeria Nicole Ríos** | `20237890` | `valeria.rios@pucp.edu.pe` | `ESTUDIANTE` | `ACTIVO` | `PucpPassword2026!` | **Estudiante nueva**: Cuota 100% limpia (0 min consumidos hoy y en semana). |
| **Admin Biblioteca CIA** | `10000001` | `admin.cia@pucp.edu.pe` | `ADMIN` | `ACTIVO` | `AdminSecure2026#` | **Administrador**: Gestión técnica de inventario y bloqueos de mantenimiento. |

---

## 📊 Cobertura por Tabla (Mínimo 5 Registros)

| Tabla | Registros | Casos Edge y Escenarios Representados |
| :--- | :---: | :--- |
| `edificios` | **5** | CIA, CCSS, Biblioteca Central, EEGGLL, y Ciencias (inactivo por obras). |
| `pisos` | **6** | CIA Piso 2 (principal), CIA Piso 1, CCSS Piso 1, BC Piso 3 (sin mapa SVG - `NULL`), EEGGLL Piso 2 (inactivo). |
| `cubiculos` | **10** | Cubículos C1 al C8 en CIA Piso 2: C4 (elegido en demo), C6 (alternativa libre), C5 (`EN_MANTENIMIENTO` en Screen 02), C8 (`FUERA_DE_SERVICIO`), más cubículos en CCSS y BC. |
| `horarios_bloque` | **6** | Bloque 1h (15:00 a 16:00), bloque 2h (15:00 a 17:00), bloque alternativo (17:30 a 19:30), mañana (10:00 a 12:00), temprano (08:00 a 09:00), nocturno (inactivo). |
| `usuarios` | **6** | Estudiante regular, titular con faltas, acompañante, titular con saldo insuficiente, estudiante con suspensión temporal de 7 días, y administrador. |
| `cuotas_usuario` | **6** | Bolsa diaria (120m) y semanal (360m): saldos completos (0m usados), saldos parciales (40m usados), saldo crítico (60m hoy), y cuota 100% agotada (120m hoy y 360m semana). |
| `reservas` | **10** | **Cubre los 6 estados del ciclo de vida**: `LIBERADA` (C4 con 80m devueltos), `CONFIRMADA` (esperando check-in con timer), `EN_USO` (en curso), `ANULADA_INASISTENCIA` (10m expirados), `CANCELADA_USUARIO` (cancelada voluntariamente), `FINALIZADA_HORA` (uso completo 100%). |
| `reserva_integrantes` | **8** | Roles `RESPONSABLE` y `ACOMPANANTE`; estados `REGISTRADO_PRESENTE` y `PENDIENTE` (acompañante que no llegó a colocar el PIN). |
| `faltas` | **5** | Falta 1 de María Rosas (Screen 11), faltas 1 y 2 de Carlos Mendoza, falta 3 que gatilla `aplico_bloqueo = true` y fija `fin_bloqueo_resultante`, y falta de Juan Pérez. |
| `transacciones_cuota` | **7** | Todos los tipos de auditoría: `DEBITO_RESERVA`, `REINTEGRO_LIBERACION` (+80m), `REINTEGRO_CANCELACION` (+60m), `REINTEGRO_ANULACION` (+120m), `REINICIO_DIARIO`, `REINICIO_SEMANAL`, y `REAJUSTE_ADMINISTRATIVO`. |
| `notificaciones` | **5** | Solicitud de liberación a titular (Screen 19), aviso de ingreso por PIN (Screen 07), alerta push urgente de check-in (faltan 3m), estados `leido = true` y `leido = false`. |
| `mantenimiento_cubiculos`| **5** | Revisión técnica express de 3 min sin cargo en C4 (Screen 12), revisión técnica activa en C5 (Screen 02), reparación mayor por cerradura dañada en C8, y limpiezas express entre turnos. |

---

## ⚡ Cómo Ejecutar en Supabase

1. Abre el **SQL Editor** en el panel de control de Supabase.
2. Si requieres limpiar datos previos, ejecuta [`reset_data.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/data/reset_data.sql).
3. Copia y ejecuta [`seed_data.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/data/seed_data.sql).
4. Verifica en el **Table Editor** que todas las tablas tengan su información poblada y que las relaciones foráneas naveguen fluidamente.
