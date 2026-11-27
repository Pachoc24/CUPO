# Scripts SQL para Supabase — CUPO PUCP

Este directorio contiene los scripts SQL estructurados, ordenados y listos para ejecutar directamente en el **SQL Editor de Supabase** (PostgreSQL 14+) para el sistema de reserva y devolución de cubículos de estudio **CUPO PUCP**.

---

## 📁 Estructura de Archivos

| Archivo | Descripción | Cuándo ejecutarlo |
| :--- | :--- | :--- |
| [`schema.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/schema.sql) / [`01_schema.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/01_schema.sql) | **DDL Principal**: Creación de las 12 tablas, UUIDs, constraints, claves foráneas, triggers `updated_at`, índices de búsqueda y comentarios explicativos. | **Paso 1 Obligatorio** |
| [`02_seed.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/02_seed.sql) | **Datos Iniciales / Semilla**: Inserta Edificios (CIA, CCSS), Pisos (Piso 2), Cubículos C1–C8 (puertas `CIA2-C01` a `CIA2-C08`), bloques horarios, usuarios de prueba (`mrosass@pucp.edu.pe`), cuotas y reservas históricas coincidentes con el mockup de la UI. | **Paso 2 Opcional (Recomendado para pruebas)** |
| [`03_functions_and_views.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/03_functions_and_views.sql) | **Lógica Transaccional (RPC) y Vistas**: Funciones almacenadas de check-in (`fn_check_in_reserva`), liberación anticipada con reintegro al minuto (`fn_liberar_reserva`), y worker cron de tolerancia de 10 min (`fn_cron_anular_reservas_expiradas`). | **Paso 3 Opcional (Para backend Supabase)** |

---

## 🚀 Guía de Ejecución en Supabase

1. Inicia sesión en tu proyecto de [Supabase](https://supabase.com/dashboard).
2. En la barra lateral izquierda, dirígete a **SQL Editor**.
3. Haz clic en **New query** (Nueva consulta).
4. Copia el contenido íntegro de [`01_schema.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/01_schema.sql) (o [`schema.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/schema.sql)), pégalo en el editor y presiona **Run** (`Ctrl + Enter` o `Cmd + Enter`).
5. (Opcional) Crea otra pestaña en el SQL Editor, copia el contenido de [`02_seed.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/02_seed.sql) y ejecútalo para tener el entorno con datos de prueba listo.
6. (Opcional) Ejecuta [`03_functions_and_views.sql`](file:///c:/Users/USUARIO/Downloads/Lab07/sql/03_functions_and_views.sql) para habilitar las funciones RPC invocables desde el cliente Supabase JavaScript/Flutter.

---

## 🧩 Orden de Creación de Tablas (Sin Dependencias Primero)

El script resuelve las dependencias en el orden exacto:

```mermaid
flowchart TD
    edificios --> pisos
    pisos --> cubiculos
    horarios_bloque
    usuarios --> cuotas_usuario
    cubiculos --> reservas
    usuarios --> reservas
    reservas --> reserva_integrantes
    usuarios --> reserva_integrantes
    reservas --> faltas
    usuarios --> faltas
    reservas --> transacciones_cuota
    usuarios --> transacciones_cuota
    reservas --> notificaciones
    usuarios --> notificaciones
    cubiculos --> mantenimiento_cubiculos
```

1. **`edificios`** (Sin dependencias)
2. **`pisos`** (Depende de `edificios`)
3. **`cubiculos`** (Depende de `pisos`)
4. **`horarios_bloque`** (Sin dependencias)
5. **`usuarios`** (Sin dependencias)
6. **`cuotas_usuario`** (Depende de `usuarios`)
7. **`reservas`** (Depende de `cubiculos` y `usuarios`)
8. **`reserva_integrantes`** (Depende de `reservas` y `usuarios`)
9. **`faltas`** (Depende de `usuarios` y `reservas`)
10. **`transacciones_cuota`** (Depende de `usuarios` y `reservas`)
11. **`notificaciones`** (Depende de `usuarios` [emisor/receptor] y `reservas`)
12. **`mantenimiento_cubiculos`** (Depende de `cubiculos`)

---

## 🛡️ Características Técnicas Implementadas

- **Claves Primarias:** `id UUID DEFAULT gen_random_uuid() PRIMARY KEY` en todas las tablas.
- **Campos de Auditoría:** `created_at TIMESTAMPTZ DEFAULT now() NOT NULL` y `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL` en cada tabla.
- **Triggers de Auditoría:** Trigger automático `trg_<tabla>_updated_at` que actualiza `updated_at = now()` ante cada `UPDATE`.
- **Reglas de Negocio en Constraints:**
  - Código PUCP con validación de 8 dígitos (`^[0-9]{8}$`).
  - Código de grupo PIN numérico de 4 dígitos (`^[0-9]{4}$`).
  - Capacidad de cubículos entre 2 y 4 personas.
  - Cuotas diarias (120 min) y semanales (360 min) con validaciones de no sobregiro.
  - Validación de coherencia de suspensión disciplinaria (`fin_bloqueo_sancion`).
  - Verificación de rangos temporales (`hora_fin > hora_inicio`).
- **Índices Estratégicos:**
  - Índices parciales de alto rendimiento para el cron de tolerancia de check-in (`WHERE estado = 'CONFIRMADA'`).
  - Índices para la búsqueda por PIN de grupo (`WHERE estado IN ('CONFIRMADA', 'EN_USO')`).
  - Índices compuestos para disponibilidad en plano y consultas por usuario.
- **Documentación en Base de Datos:** Comentarios formales `COMMENT ON TABLE` y `COMMENT ON COLUMN` visualizables directamente en el Table Editor de Supabase Studio.
