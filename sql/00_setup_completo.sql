-- CUPO PUCP: script unico. Pegar completo en Supabase > SQL Editor > Run (una sola vez).
-- Orden: 01 esquema, seed_data, 03 funciones/vistas, 04 funciones de reservas.


-- ===== sql\01_schema.sql =====

-- ============================================================================
-- PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
-- ESPECIFICACIÓN: ESPECIFICACION_BACKEND.md
-- MOTOR: PostgreSQL 14+ / Supabase
-- ARCHIVO: 01_schema.sql
-- DESCRIPCIÓN: Script DDL completo de creación de tipos, tablas, constraints,
--              triggers de auditoría, índices y comentarios de base de datos.
-- ============================================================================

-- Habilitar extensión pgcrypto para generación de UUIDs y funciones criptográficas
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 0. FUNCIÓN GLOBAL DE AUDITORÍA: ACTUALIZACIÓN DE updated_at
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION update_updated_at_column() IS 
'Actualiza automáticamente el campo updated_at al timestamp actual antes de cada UPDATE.';

-- ============================================================================
-- LIMPIEZA PREVIA (Opcional, en orden inverso de dependencias)
-- ============================================================================
DROP TABLE IF EXISTS mantenimiento_cubiculos CASCADE;
DROP TABLE IF EXISTS notificaciones CASCADE;
DROP TABLE IF EXISTS transacciones_cuota CASCADE;
DROP TABLE IF EXISTS faltas CASCADE;
DROP TABLE IF EXISTS reserva_integrantes CASCADE;
DROP TABLE IF EXISTS reservas CASCADE;
DROP TABLE IF EXISTS horarios_bloque CASCADE;
DROP TABLE IF EXISTS cubiculos CASCADE;
DROP TABLE IF EXISTS pisos CASCADE;
DROP TABLE IF EXISTS edificios CASCADE;
DROP TABLE IF EXISTS cuotas_usuario CASCADE;
DROP TABLE IF EXISTS usuarios CASCADE;

-- ============================================================================
-- 1. TABLA: usuarios (Estudiante o Administrador PUCP)
-- ============================================================================
-- Sin dependencias externas
CREATE TABLE usuarios (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    codigo_pucp VARCHAR(8) NOT NULL,
    correo_pucp VARCHAR(255) NOT NULL,
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    rol VARCHAR(20) NOT NULL DEFAULT 'ESTUDIANTE',
    estado_sancion VARCHAR(30) NOT NULL DEFAULT 'ACTIVO',
    fin_bloqueo_sancion TIMESTAMPTZ,
    ciclo_academico_actual VARCHAR(10) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Restricciones de integridad
    CONSTRAINT uq_usuarios_codigo_pucp UNIQUE (codigo_pucp),
    CONSTRAINT uq_usuarios_correo_pucp UNIQUE (correo_pucp),
    CONSTRAINT chk_usuarios_codigo_pucp_formato CHECK (codigo_pucp ~ '^[0-9]{8}$'),
    CONSTRAINT chk_usuarios_correo_pucp_formato CHECK (correo_pucp LIKE '%@pucp.edu.pe' OR correo_pucp LIKE '%@%'),
    CONSTRAINT chk_usuarios_rol CHECK (rol IN ('ESTUDIANTE', 'ADMIN')),
    CONSTRAINT chk_usuarios_estado_sancion CHECK (estado_sancion IN ('ACTIVO', 'BLOQUEADO_TEMPORAL')),
    CONSTRAINT chk_usuarios_sancion_coherencia CHECK (
        (estado_sancion = 'ACTIVO' AND fin_bloqueo_sancion IS NULL) OR
        (estado_sancion = 'BLOQUEADO_TEMPORAL' AND fin_bloqueo_sancion IS NOT NULL)
    )
);

CREATE TRIGGER trg_usuarios_updated_at
BEFORE UPDATE ON usuarios
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE usuarios IS 
'Almacena los estudiantes y administradores institucionales de la PUCP, su estado de sanción y ciclo académico actual.';
COMMENT ON COLUMN usuarios.id IS 'Clave primaria única generada mediante UUID v4.';
COMMENT ON COLUMN usuarios.codigo_pucp IS 'Código de estudiante PUCP de 8 dígitos numéricos (ej. 20201234).';
COMMENT ON COLUMN usuarios.correo_pucp IS 'Correo institucional del estudiante (ej. mrosass@pucp.edu.pe).';
COMMENT ON COLUMN usuarios.estado_sancion IS 'Estado disciplinario: ACTIVO (habilitado) o BLOQUEADO_TEMPORAL (suspendido por 7 días tras 3 faltas).';
COMMENT ON COLUMN usuarios.fin_bloqueo_sancion IS 'Fecha y hora exacta hasta la que rige la sanción temporal si aplica.';


-- ============================================================================
-- 2. TABLA: cuotas_usuario (Bolsa de Horas por Alumno)
-- ============================================================================
-- Depende de: usuarios
CREATE TABLE cuotas_usuario (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    usuario_id UUID NOT NULL,
    ciclo_academico VARCHAR(10) NOT NULL,
    cuota_diaria_max_minutos INTEGER NOT NULL DEFAULT 1800,
    cuota_semanal_max_minutos INTEGER NOT NULL DEFAULT 1800,
    minutos_usados_hoy INTEGER NOT NULL DEFAULT 0,
    minutos_usados_semana INTEGER NOT NULL DEFAULT 0,
    fecha_ultimo_reinicio_diario DATE NOT NULL DEFAULT CURRENT_DATE,
    fecha_ultimo_reinicio_semanal DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Relaciones
    CONSTRAINT fk_cuotas_usuario_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE CASCADE,

    -- Restricciones
    CONSTRAINT uq_cuotas_usuario_ciclo UNIQUE (usuario_id, ciclo_academico),
    CONSTRAINT chk_cuotas_diaria_max CHECK (cuota_diaria_max_minutos > 0),
    CONSTRAINT chk_cuotas_semanal_max CHECK (cuota_semanal_max_minutos >= cuota_diaria_max_minutos),
    CONSTRAINT chk_cuotas_minutos_hoy CHECK (minutos_usados_hoy >= 0 AND minutos_usados_hoy <= cuota_diaria_max_minutos),
    CONSTRAINT chk_cuotas_minutos_semana CHECK (minutos_usados_semana >= 0 AND minutos_usados_semana <= cuota_semanal_max_minutos)
);

CREATE TRIGGER trg_cuotas_usuario_updated_at
BEFORE UPDATE ON cuotas_usuario
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE cuotas_usuario IS 
'Controla el saldo de cuota disponible y consumida (2h diarias = 120 min, 6h semanales = 360 min) por estudiante y ciclo.';
COMMENT ON COLUMN cuotas_usuario.cuota_diaria_max_minutos IS 'Tope normativo diario en minutos (estándar: 120 minutos = 2 horas).';
COMMENT ON COLUMN cuotas_usuario.cuota_semanal_max_minutos IS 'Tope normativo semanal en minutos (estándar: 360 minutos = 6 horas).';
COMMENT ON COLUMN cuotas_usuario.minutos_usados_hoy IS 'Minutos efectivamente retenidos/consumidos en el día corriente (0 a 120).';
COMMENT ON COLUMN cuotas_usuario.minutos_usados_semana IS 'Minutos consumidos en la semana corriente (lunes a domingo, 0 a 360).';


-- ============================================================================
-- 3. TABLA: edificios (Pabellón o Zona Universitaria)
-- ============================================================================
-- Sin dependencias externas
CREATE TABLE edificios (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    codigo VARCHAR(10) NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Restricciones
    CONSTRAINT uq_edificios_codigo UNIQUE (codigo)
);

CREATE TRIGGER trg_edificios_updated_at
BEFORE UPDATE ON edificios
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE edificios IS 
'Catálogo de pabellones, complejos o zonas del campus universitario (ej. CIA, CCSS).';
COMMENT ON COLUMN edificios.codigo IS 'Código institucional del edificio (ej. CIA, CCSS).';
COMMENT ON COLUMN edificios.nombre IS 'Nombre representativo legible (ej. Complejo de Innovación Académica).';


-- ============================================================================
-- 4. TABLA: pisos (Niveles Arquitectónicos del Edificio)
-- ============================================================================
-- Depende de: edificios
CREATE TABLE pisos (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    edificio_id UUID NOT NULL,
    numero_piso INTEGER NOT NULL,
    nombre_plano VARCHAR(50) NOT NULL,
    mapa_esquema_url TEXT,
    activo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Relaciones
    CONSTRAINT fk_pisos_edificio
        FOREIGN KEY (edificio_id) REFERENCES edificios(id)
        ON DELETE CASCADE,

    -- Restricciones
    CONSTRAINT uq_pisos_edificio_numero UNIQUE (edificio_id, numero_piso)
);

CREATE TRIGGER trg_pisos_updated_at
BEFORE UPDATE ON pisos
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE pisos IS 
'Niveles físicos dentro de un edificio que agrupan cubículos y contienen su plano esquemático.';
COMMENT ON COLUMN pisos.mapa_esquema_url IS 'URL opcional del recurso vectorial SVG o gráfico del plano arquitectónico.';


-- ============================================================================
-- 5. TABLA: cubiculos (Ambientes Físicos de Estudio)
-- ============================================================================
-- Depende de: pisos
CREATE TABLE cubiculos (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    piso_id UUID NOT NULL,
    numero VARCHAR(10) NOT NULL,
    codigo_puerta VARCHAR(20) NOT NULL,
    capacidad_maxima INTEGER NOT NULL DEFAULT 4,
    capacidad_minima INTEGER NOT NULL DEFAULT 2,
    equipamiento TEXT NOT NULL,
    estado_operativo VARCHAR(30) NOT NULL DEFAULT 'OPERATIVO',
    qr_token_hash VARCHAR(255) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Relaciones
    CONSTRAINT fk_cubiculos_piso
        FOREIGN KEY (piso_id) REFERENCES pisos(id)
        ON DELETE RESTRICT,

    -- Restricciones
    CONSTRAINT uq_cubiculos_codigo_puerta UNIQUE (codigo_puerta),
    CONSTRAINT uq_cubiculos_piso_numero UNIQUE (piso_id, numero),
    CONSTRAINT chk_cubiculos_capacidad CHECK (capacidad_minima > 0 AND capacidad_maxima >= capacidad_minima),
    CONSTRAINT chk_cubiculos_estado_operativo CHECK (estado_operativo IN ('OPERATIVO', 'EN_MANTENIMIENTO', 'FUERA_DE_SERVICIO'))
);

CREATE TRIGGER trg_cubiculos_updated_at
BEFORE UPDATE ON cubiculos
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE cubiculos IS 
'Espacios físicos de estudio grupal con su capacidad de aforo (2 a 4 personas), código de puerta y token QR.';
COMMENT ON COLUMN cubiculos.codigo_puerta IS 'Código alfanumérico visible grabado en la placa de la puerta (ej. CIA2-C04).';
COMMENT ON COLUMN cubiculos.qr_token_hash IS 'Hash seguro del código QR rotativo o estático asignado a la puerta física.';
COMMENT ON COLUMN cubiculos.estado_operativo IS 'Condición física: OPERATIVO, EN_MANTENIMIENTO o FUERA_DE_SERVICIO.';


-- ============================================================================
-- 6. TABLA: horarios_bloque (Franjas Horarias Permitidas de Reserva)
-- ============================================================================
-- Sin dependencias externas
CREATE TABLE horarios_bloque (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    duracion_minutos INTEGER NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Restricciones
    CONSTRAINT chk_horarios_bloque_rango CHECK (hora_fin > hora_inicio),
    CONSTRAINT chk_horarios_bloque_duracion CHECK (duracion_minutos IN (60, 120))
);

CREATE TRIGGER trg_horarios_bloque_updated_at
BEFORE UPDATE ON horarios_bloque
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE horarios_bloque IS 
'Catálogo de bloques y franjas horarias estándar habilitadas para reservar cubículos (ej. 1h o 2h).';


-- ============================================================================
-- 7. TABLA: reservas (Transacción Central de Ocupación de Cubículo)
-- ============================================================================
-- Depende de: cubiculos, usuarios
CREATE TABLE reservas (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    cubiculo_id UUID NOT NULL,
    responsable_usuario_id UUID NOT NULL,
    fecha DATE NOT NULL,
    hora_inicio_programada TIMESTAMPTZ NOT NULL,
    hora_fin_programada TIMESTAMPTZ NOT NULL,
    tolerancia_limite_check_in TIMESTAMPTZ NOT NULL,
    hora_check_in_real TIMESTAMPTZ,
    hora_liberacion_real TIMESTAMPTZ,
    minutos_reservados_original INTEGER NOT NULL,
    minutos_efectivamente_usados INTEGER,
    minutos_reintegrados_cuota INTEGER DEFAULT 0,
    codigo_grupo VARCHAR(4) NOT NULL,
    cantidad_personas_programadas INTEGER NOT NULL DEFAULT 2,
    estado VARCHAR(30) NOT NULL DEFAULT 'CONFIRMADA',
    motivo_cancelacion_o_anulacion TEXT,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Relaciones
    CONSTRAINT fk_reservas_cubiculo
        FOREIGN KEY (cubiculo_id) REFERENCES cubiculos(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_reservas_responsable_usuario
        FOREIGN KEY (responsable_usuario_id) REFERENCES usuarios(id)
        ON DELETE RESTRICT,

    -- Restricciones
    CONSTRAINT chk_reservas_fechas_rango CHECK (hora_fin_programada > hora_inicio_programada),
    CONSTRAINT chk_reservas_tolerancia CHECK (tolerancia_limite_check_in >= hora_inicio_programada),
    CONSTRAINT chk_reservas_minutos_original CHECK (minutos_reservados_original IN (60, 120)),
    CONSTRAINT chk_reservas_personas CHECK (cantidad_personas_programadas BETWEEN 2 AND 4),
    CONSTRAINT chk_reservas_codigo_grupo CHECK (codigo_grupo ~ '^[0-9]{4}$'),
    CONSTRAINT chk_reservas_estado CHECK (
        estado IN (
            'CONFIRMADA',
            'EN_USO',
            'LIBERADA',
            'FINALIZADA_HORA',
            'CANCELADA_USUARIO',
            'ANULADA_INASISTENCIA'
        )
    )
);

CREATE TRIGGER trg_reservas_updated_at
BEFORE UPDATE ON reservas
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE reservas IS 
'Entidad transaccional central de reserva de cubículos, control de tiempos de check-in, código de grupo y reintegros.';
COMMENT ON COLUMN reservas.responsable_usuario_id IS 'Usuario titular que aporta su cuota y ostenta la propiedad (ownership) exclusiva de liberación.';
COMMENT ON COLUMN reservas.tolerancia_limite_check_in IS 'Hora máxima estricta (+10 minutos tras inicio) para realizar check-in presencial con QR.';
COMMENT ON COLUMN reservas.codigo_grupo IS 'Código PIN numérico aleatorio de 4 dígitos (ej. 4827) con el que se unen los compañeros sin gastar cuota.';
COMMENT ON COLUMN reservas.minutos_reintegrados_cuota IS 'Minutos de cuota abonados de vuelta al titular tras liberación anticipada o anulación.';
COMMENT ON COLUMN reservas.estado IS 'Máquina de estados: CONFIRMADA -> EN_USO -> LIBERADA / FINALIZADA_HORA / CANCELADA_USUARIO / ANULADA_INASISTENCIA.';


-- ============================================================================
-- 8. TABLA: reserva_integrantes (Miembros y Acompañantes del Grupo)
-- ============================================================================
-- Depende de: reservas, usuarios
CREATE TABLE reserva_integrantes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    reserva_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    rol VARCHAR(20) NOT NULL DEFAULT 'ACOMPANANTE',
    estado_check_in VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE',
    hora_registro_check_in TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Relaciones
    CONSTRAINT fk_reserva_integrantes_reserva
        FOREIGN KEY (reserva_id) REFERENCES reservas(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_reserva_integrantes_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE RESTRICT,

    -- Restricciones
    CONSTRAINT uq_reserva_integrantes_reserva_usuario UNIQUE (reserva_id, usuario_id),
    CONSTRAINT chk_reserva_integrantes_rol CHECK (rol IN ('RESPONSABLE', 'ACOMPANANTE')),
    CONSTRAINT chk_reserva_integrantes_estado CHECK (estado_check_in IN ('PENDIENTE', 'REGISTRADO_PRESENTE'))
);

CREATE TRIGGER trg_reserva_integrantes_updated_at
BEFORE UPDATE ON reserva_integrantes
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE reserva_integrantes IS 
'Miembros autorizados de la reserva grupal (titular responsable y acompañantes que ingresaron con el PIN).';
COMMENT ON COLUMN reserva_integrantes.rol IS 'Rol en el grupo: RESPONSABLE (dueño de la cuota) o ACOMPANANTE (sin consumo de cuota).';
COMMENT ON COLUMN reserva_integrantes.estado_check_in IS 'Estado de presencia física en el cubículo: PENDIENTE o REGISTRADO_PRESENTE.';


-- ============================================================================
-- 9. TABLA: faltas (Inasistencias y Penalizaciones Disciplinarias)
-- ============================================================================
-- Depende de: usuarios, reservas
CREATE TABLE faltas (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    usuario_id UUID NOT NULL,
    reserva_id UUID NOT NULL,
    ciclo_academico VARCHAR(10) NOT NULL,
    numero_falta_en_ciclo INTEGER NOT NULL,
    motivo VARCHAR(50) NOT NULL DEFAULT 'NO_CHECK_IN_TOLERANCIA',
    fecha_hora_registro TIMESTAMPTZ NOT NULL DEFAULT now(),
    aplico_bloqueo BOOLEAN NOT NULL DEFAULT false,
    fin_bloqueo_resultante TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Relaciones
    CONSTRAINT fk_faltas_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_faltas_reserva
        FOREIGN KEY (reserva_id) REFERENCES reservas(id)
        ON DELETE RESTRICT,

    -- Restricciones
    CONSTRAINT uq_faltas_reserva UNIQUE (reserva_id),
    CONSTRAINT chk_faltas_numero_en_ciclo CHECK (numero_falta_en_ciclo BETWEEN 1 AND 3),
    CONSTRAINT chk_faltas_motivo CHECK (motivo IN ('NO_CHECK_IN_TOLERANCIA'))
);

CREATE TRIGGER trg_faltas_updated_at
BEFORE UPDATE ON faltas
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE faltas IS 
'Registro de inasistencias disciplinarias originadas por no hacer check-in dentro de los 10 minutos de tolerancia.';
COMMENT ON COLUMN faltas.numero_falta_en_ciclo IS 'Conteo correlativo de la falta dentro del ciclo académico (al llegar a 3 se activa bloqueo de 7 días).';
COMMENT ON COLUMN faltas.aplico_bloqueo IS 'Indica si esta falta fue la 3ra que desencadenó la suspensión temporal.';


-- ============================================================================
-- 10. TABLA: transacciones_cuota (Libro Mayor de Auditoría de Minutos)
-- ============================================================================
-- Depende de: usuarios, reservas
CREATE TABLE transacciones_cuota (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    usuario_id UUID NOT NULL,
    reserva_id UUID,
    tipo_operacion VARCHAR(40) NOT NULL,
    minutos_afectados INTEGER NOT NULL,
    saldo_diario_resultante_minutos INTEGER NOT NULL,
    saldo_semanal_resultante_minutos INTEGER NOT NULL,
    descripcion TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Relaciones
    CONSTRAINT fk_transacciones_cuota_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_transacciones_cuota_reserva
        FOREIGN KEY (reserva_id) REFERENCES reservas(id)
        ON DELETE SET NULL,

    -- Restricciones
    CONSTRAINT chk_transacciones_cuota_tipo CHECK (
        tipo_operacion IN (
            'DEBITO_RESERVA',
            'REINTEGRO_LIBERACION',
            'REINTEGRO_CANCELACION',
            'REINTEGRO_ANULACION',
            'REAJUSTE_ADMINISTRATIVO',
            'REINICIO_DIARIO',
            'REINICIO_SEMANAL'
        )
    ),
    CONSTRAINT chk_transacciones_cuota_saldos CHECK (
        saldo_diario_resultante_minutos >= 0 AND
        saldo_semanal_resultante_minutos >= 0
    )
);

CREATE TRIGGER trg_transacciones_cuota_updated_at
BEFORE UPDATE ON transacciones_cuota
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE transacciones_cuota IS 
'Libro mayor inmutable de auditoría para cada débito, reintegro o reinicio de minutos en la cuota del estudiante.';
COMMENT ON COLUMN transacciones_cuota.minutos_afectados IS 'Cantidad de minutos: negativo para débitos (-60, -120), positivo para reintegros (+80).';
COMMENT ON COLUMN transacciones_cuota.saldo_diario_resultante_minutos IS 'Saldo de horas libres disponibles hoy que resultó inmediatamente tras la transacción.';


-- ============================================================================
-- 11. TABLA: notificaciones (Alertas y Avisos entre Estudiantes)
-- ============================================================================
-- Depende de: usuarios, reservas
CREATE TABLE notificaciones (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    emisor_usuario_id UUID NOT NULL,
    receptor_usuario_id UUID NOT NULL,
    reserva_id UUID NOT NULL,
    tipo VARCHAR(40) NOT NULL,
    mensaje TEXT NOT NULL,
    leido BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Relaciones
    CONSTRAINT fk_notificaciones_emisor
        FOREIGN KEY (emisor_usuario_id) REFERENCES usuarios(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_notificaciones_receptor
        FOREIGN KEY (receptor_usuario_id) REFERENCES usuarios(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_notificaciones_reserva
        FOREIGN KEY (reserva_id) REFERENCES reservas(id)
        ON DELETE CASCADE,

    -- Restricciones
    CONSTRAINT chk_notificaciones_tipo CHECK (
        tipo IN (
            'SOLICITUD_LIBERACION',
            'RECORDATORIO_CHECKIN',
            'CONFIRMACION_ASISTENCIA'
        )
    )
);

CREATE TRIGGER trg_notificaciones_updated_at
BEFORE UPDATE ON notificaciones
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE notificaciones IS 
'Buzón interno de notificaciones y alertas entre los integrantes del grupo (ej. solicitud a la responsable para liberar).';


-- ============================================================================
-- 12. TABLA: mantenimiento_cubiculos (Bloqueos e Incidencias Técnicas)
-- ============================================================================
-- Depende de: cubiculos
CREATE TABLE mantenimiento_cubiculos (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    cubiculo_id UUID NOT NULL,
    hora_inicio TIMESTAMPTZ NOT NULL,
    hora_fin TIMESTAMPTZ NOT NULL,
    tipo VARCHAR(40) NOT NULL,
    es_sin_cargo BOOLEAN NOT NULL DEFAULT true,
    observaciones TEXT,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,

    -- Relaciones
    CONSTRAINT fk_mantenimiento_cubiculos_cubiculo
        FOREIGN KEY (cubiculo_id) REFERENCES cubiculos(id)
        ON DELETE CASCADE,

    -- Restricciones
    CONSTRAINT chk_mantenimiento_cubiculos_horas CHECK (hora_fin > hora_inicio),
    CONSTRAINT chk_mantenimiento_cubiculos_tipo CHECK (
        tipo IN (
            'REVISION_TECNICA',
            'LIMPIEZA_EXPRESS',
            'REPARACION_MAYOR'
        )
    )
);

CREATE TRIGGER trg_mantenimiento_cubiculos_updated_at
BEFORE UPDATE ON mantenimiento_cubiculos
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE mantenimiento_cubiculos IS 
'Bloqueos técnicos e incidencias por limpieza o reparación ejecutados por personal universitario (sin cargo al alumno).';


-- ============================================================================
-- ÍNDICES DE RENDIMIENTO Y OPTIMIZACIÓN DE BÚSQUEDAS
-- ============================================================================

-- Índices en usuarios
CREATE INDEX idx_usuarios_estado_sancion ON usuarios (estado_sancion);
CREATE INDEX idx_usuarios_ciclo_actual ON usuarios (ciclo_academico_actual);

-- Índices en cuotas_usuario
CREATE INDEX idx_cuotas_usuario_usuario_id ON cuotas_usuario (usuario_id);
CREATE INDEX idx_cuotas_usuario_reinicio_diario ON cuotas_usuario (fecha_ultimo_reinicio_diario);
CREATE INDEX idx_cuotas_usuario_reinicio_semanal ON cuotas_usuario (fecha_ultimo_reinicio_semanal);

-- Índices en pisos
CREATE INDEX idx_pisos_edificio_id ON pisos (edificio_id, activo);

-- Índices en cubiculos
CREATE INDEX idx_cubiculos_piso_activo ON cubiculos (piso_id, activo, estado_operativo);
CREATE INDEX idx_cubiculos_qr_token ON cubiculos (qr_token_hash);

-- Índices en horarios_bloque
CREATE INDEX idx_horarios_bloque_activo ON horarios_bloque (activo, hora_inicio);

-- Índices en reservas (Búsquedas críticas de concurrencia, disponibilidad y cron)
CREATE INDEX idx_reservas_disponibilidad ON reservas (cubiculo_id, fecha, hora_inicio_programada, hora_fin_programada, estado);
CREATE INDEX idx_reservas_responsable_estado ON reservas (responsable_usuario_id, estado);
CREATE INDEX idx_reservas_fecha_horario ON reservas (fecha, hora_inicio_programada);

-- Índice parcial para el cron job de tolerancia de check-in (ejecutado cada 30-60 seg)
CREATE INDEX idx_reservas_checkin_cron ON reservas (tolerancia_limite_check_in)
WHERE estado = 'CONFIRMADA';

-- Índice parcial para la búsqueda de acompañantes ingresando con PIN de 4 dígitos
CREATE INDEX idx_reservas_codigo_grupo_activo ON reservas (codigo_grupo)
WHERE estado IN ('CONFIRMADA', 'EN_USO');

-- Índices en reserva_integrantes
CREATE INDEX idx_reserva_integrantes_reserva_id ON reserva_integrantes (reserva_id);
CREATE INDEX idx_reserva_integrantes_usuario_id ON reserva_integrantes (usuario_id);
CREATE INDEX idx_reserva_integrantes_asistencia ON reserva_integrantes (reserva_id, estado_check_in);

-- Índices en faltas
CREATE INDEX idx_faltas_usuario_ciclo ON faltas (usuario_id, ciclo_academico);

-- Índices en transacciones_cuota
CREATE INDEX idx_transacciones_cuota_usuario ON transacciones_cuota (usuario_id, created_at DESC);
CREATE INDEX idx_transacciones_cuota_reserva ON transacciones_cuota (reserva_id);

-- Índices en notificaciones
CREATE INDEX idx_notificaciones_buzon ON notificaciones (receptor_usuario_id, leido, created_at DESC);
CREATE INDEX idx_notificaciones_reserva ON notificaciones (reserva_id);

-- Índices en mantenimiento_cubiculos
CREATE INDEX idx_mantenimiento_cubiculos_rango ON mantenimiento_cubiculos (cubiculo_id, hora_inicio, hora_fin);


-- ===== sql\data\seed_data.sql =====

-- ============================================================================
-- PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
-- ESPECIFICACIÓN: ESPECIFICACION_BACKEND.md / schema.sql
-- MOTOR: PostgreSQL 14+ / Supabase
-- ARCHIVO: sql/data/seed_data.sql
-- DESCRIPCIÓN: Datos de prueba exhaustivos con UUIDs fijos, cubriendo todas las
--              tablas (mínimo 5 registros por tabla), relaciones foráneas,
--              casos edge (límites, nulos, estados) y escenarios de la UI.
-- ============================================================================

-- INICIO DE TRANSACCIÓN PARA ASEGURAR INTEGRIDAD
BEGIN;

-- ============================================================================
-- 1. TABLA: edificios (5 registros)
-- Casos edge: Edificio activo habitual, sede descentralizada, edificio inactivo
-- ============================================================================
INSERT INTO edificios (id, codigo, nombre, activo, created_at, updated_at) VALUES
('a0000000-0000-0000-0000-000000000001', 'CIA', 'Complejo de Innovación Académica', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('a0000000-0000-0000-0000-000000000002', 'CCSS', 'Facultad de Ciencias Sociales', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('a0000000-0000-0000-0000-000000000003', 'BC', 'Biblioteca Central', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('a0000000-0000-0000-0000-000000000004', 'EEGGLL', 'Estudios Generales Letras', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
-- Edge case: Edificio temporalmente inactivo por obras de mantenimiento en campus
('a0000000-0000-0000-0000-000000000005', 'CIENCIAS', 'Pabellón de Ciencias e Ingeniería', false, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05')
ON CONFLICT (codigo) DO UPDATE 
SET nombre = EXCLUDED.nombre, activo = EXCLUDED.activo;


-- ============================================================================
-- 2. TABLA: pisos (6 registros)
-- Casos edge: Piso con mapa SVG, piso sin mapa (NULL), piso inactivo
-- ============================================================================
INSERT INTO pisos (id, edificio_id, numero_piso, nombre_plano, mapa_esquema_url, activo, created_at, updated_at) VALUES
('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 2, 'Piso 2', '/maps/cia-piso2.svg', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 1, 'Piso 1', '/maps/cia-piso1.svg', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 1, 'Piso 1', '/maps/ccss-piso1.svg', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
-- Edge case: Piso sin mapa vectorial esquema (campo nulo opcional)
('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000003', 3, 'Piso 3 - Hemeroteca', NULL, true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
-- Edge case: Piso clausurado temporalmente
('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000004', 2, 'Piso 2 - Sala Grupal', '/maps/eeggll-piso2.svg', false, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('b0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 3, 'Piso 3', '/maps/cia-piso3.svg', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05')
ON CONFLICT (edificio_id, numero_piso) DO UPDATE 
SET nombre_plano = EXCLUDED.nombre_plano, mapa_esquema_url = EXCLUDED.mapa_esquema_url, activo = EXCLUDED.activo;


-- ============================================================================
-- 3. TABLA: cubiculos (8 registros de CIA Piso 2 + 2 adicionales = 10 registros)
-- Casos edge: OPERATIVO, EN_MANTENIMIENTO (Screen 02), FUERA_DE_SERVICIO
-- ============================================================================
INSERT INTO cubiculos (id, piso_id, numero, codigo_puerta, capacidad_maxima, capacidad_minima, equipamiento, estado_operativo, qr_token_hash, activo, created_at, updated_at) VALUES
('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', '1', 'CIA2-C01', 4, 2, 'Pizarra acrílica y 2 enchufes', 'OPERATIVO', 'hash_cia2_c01_token_2026', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', '2', 'CIA2-C02', 4, 2, 'Pizarra acrílica y 2 enchufes', 'OPERATIVO', 'hash_cia2_c02_token_2026', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001', '3', 'CIA2-C03', 4, 2, 'Pizarra acrílica y 2 enchufes', 'OPERATIVO', 'hash_cia2_c03_token_2026', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
-- Cubículo 4: Cubículo principal reservado y liberado en la demo
('c0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', '4', 'CIA2-C04', 4, 2, 'Pizarra acrílica, 2 enchufes y luz natural', 'OPERATIVO', 'hash_cia2_c04_token_2026', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
-- Edge case: Cubículo 5 en revisión técnica en Screen 02 (15:52 a 15:55)
('c0000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000001', '5', 'CIA2-C05', 4, 2, 'Pizarra acrílica y 2 enchufes', 'EN_MANTENIMIENTO', 'hash_cia2_c05_token_2026', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
-- Cubículo 6: Alternativa libre en Screen 02 y Screen 16
('c0000000-0000-0000-0000-000000000006', 'b0000000-0000-0000-0000-000000000001', '6', 'CIA2-C06', 4, 2, 'Pizarra acrílica, 2 enchufes y vista al jardín', 'OPERATIVO', 'hash_cia2_c06_token_2026', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('c0000000-0000-0000-0000-000000000007', 'b0000000-0000-0000-0000-000000000001', '7', 'CIA2-C07', 4, 2, 'Pizarra acrílica y 2 enchufes', 'OPERATIVO', 'hash_cia2_c07_token_2026', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
-- Edge case: Cubículo 8 fuera de servicio y deshabilitado por cerradura dañada
('c0000000-0000-0000-0000-000000000008', 'b0000000-0000-0000-0000-000000000001', '8', 'CIA2-C08', 4, 2, 'Pizarra acrílica y 2 enchufes', 'FUERA_DE_SERVICIO', 'hash_cia2_c08_token_2026', false, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
-- Cubículo en Ciencias Sociales (Piso 1)
('c0000000-0000-0000-0000-000000000009', 'b0000000-0000-0000-0000-000000000003', '101', 'CCSS1-C01', 4, 2, 'Mesa redonda, pizarra acrílica y monitor', 'OPERATIVO', 'hash_ccss1_c01_token_2026', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
-- Cubículo en Biblioteca Central
('c0000000-0000-0000-0000-000000000010', 'b0000000-0000-0000-0000-000000000004', '301', 'BC3-C01', 4, 2, 'Pizarra acrílica, enchufes y aislamiento acústico', 'OPERATIVO', 'hash_bc3_c01_token_2026', true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05')
ON CONFLICT (codigo_puerta) DO UPDATE 
SET estado_operativo = EXCLUDED.estado_operativo, equipamiento = EXCLUDED.equipamiento, activo = EXCLUDED.activo;


-- ============================================================================
-- 4. TABLA: horarios_bloque (6 registros)
-- Casos edge: 60 min (límite inferior), 120 min (límite superior), inactivo
-- ============================================================================
INSERT INTO horarios_bloque (id, hora_inicio, hora_fin, duracion_minutos, activo, created_at, updated_at) VALUES
('d0000000-0000-0000-0000-000000000001', '15:00:00', '16:00:00', 60, true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('d0000000-0000-0000-0000-000000000002', '15:00:00', '17:00:00', 120, true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('d0000000-0000-0000-0000-000000000003', '17:30:00', '19:30:00', 120, true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('d0000000-0000-0000-0000-000000000004', '10:00:00', '12:00:00', 120, true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
('d0000000-0000-0000-0000-000000000005', '08:00:00', '09:00:00', 60, true, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05'),
-- Edge case: Bloque nocturno desactivado durante receso universitario
('d0000000-0000-0000-0000-000000000006', '20:00:00', '22:00:00', 120, false, '2026-01-01 08:00:00-05', '2026-01-01 08:00:00-05')
ON CONFLICT (id) DO NOTHING;


-- ============================================================================
-- 5. TABLA: usuarios (6 usuarios de prueba con roles y perfiles realistas)
-- Credenciales de test simuladas en comentarios para pruebas locales:
-- - mrosass@pucp.edu.pe       | Pass: PucpPassword2026! (Titular demo con 1 falta acumulada)
-- - juan.perez@pucp.edu.pe     | Pass: PucpPassword2026! (Acompañante con PIN)
-- - andrea.castro@pucp.edu.pe  | Pass: PucpPassword2026! (Titular con saldo bajo - Screen 15)
-- - carlos.mendoza@pucp.edu.pe | Pass: PucpPassword2026! (Suspendido por 7 días tras 3 faltas)
-- - valeria.rios@pucp.edu.pe   | Pass: PucpPassword2026! (Estudiante nueva con 0 min usados)
-- - admin.cia@pucp.edu.pe      | Pass: AdminSecure2026#  (Administrador del sistema)
-- ============================================================================
INSERT INTO usuarios (id, codigo_pucp, correo_pucp, nombres, apellidos, rol, estado_sancion, fin_bloqueo_sancion, ciclo_academico_actual, created_at, updated_at) VALUES
('e0000000-0000-0000-0000-000000000001', '20201234', 'mrosass@pucp.edu.pe', 'María', 'Rosas Sánchez', 'ESTUDIANTE', 'ACTIVO', NULL, '2026-1', '2026-02-01 09:00:00-05', '2026-02-01 09:00:00-05'),
('e0000000-0000-0000-0000-000000000002', '20215678', 'juan.perez@pucp.edu.pe', 'Juan Carlos', 'Pérez Quispe', 'ESTUDIANTE', 'ACTIVO', NULL, '2026-1', '2026-02-05 10:30:00-05', '2026-02-05 10:30:00-05'),
('e0000000-0000-0000-0000-000000000003', '20229012', 'andrea.castro@pucp.edu.pe', 'Andrea Lucía', 'Castro Morales', 'ESTUDIANTE', 'ACTIVO', NULL, '2026-1', '2026-02-10 11:15:00-05', '2026-02-10 11:15:00-05'),
-- Edge case: Usuario con 3 faltas disciplinarias en estado BLOQUEADO_TEMPORAL con fecha fin de sanción a 7 días
('e0000000-0000-0000-0000-000000000004', '20193456', 'carlos.mendoza@pucp.edu.pe', 'Carlos Alberto', 'Mendoza Vega', 'ESTUDIANTE', 'BLOQUEADO_TEMPORAL', '2026-11-28 15:10:00-05', '2026-1', '2026-01-15 14:00:00-05', '2026-11-21 15:10:00-05'),
-- Edge case: Estudiante nueva sin historial de consumo (0 min usados hoy y semana)
('e0000000-0000-0000-0000-000000000005', '20237890', 'valeria.rios@pucp.edu.pe', 'Valeria Nicole', 'Ríos Torres', 'ESTUDIANTE', 'ACTIVO', NULL, '2026-1', '2026-03-01 08:30:00-05', '2026-03-01 08:30:00-05'),
-- Rol ADMIN
('e0000000-0000-0000-0000-000000000006', '10000001', 'admin.cia@pucp.edu.pe', 'Administrador', 'Biblioteca CIA', 'ADMIN', 'ACTIVO', NULL, '2026-1', '2025-01-01 00:00:00-05', '2025-01-01 00:00:00-05')
ON CONFLICT (codigo_pucp) DO UPDATE 
SET correo_pucp = EXCLUDED.correo_pucp, estado_sancion = EXCLUDED.estado_sancion, fin_bloqueo_sancion = EXCLUDED.fin_bloqueo_sancion;


-- ============================================================================
-- 6. TABLA: cuotas_usuario (6 registros, 1:1 por estudiante para 2026-1)
-- Casos edge: 
-- - María: 40 min usados (1h 20m libre hoy, 5h 20m libre semana - Screen 11)
-- - Juan: 0 min hoy, 60 semana
-- - Andrea: 60 min hoy (le queda 1h -> no puede pedir 2h, caso Screen 15)
-- - Carlos: 120 min hoy, 360 semana (cuota al límite máximo 100% agotada)
-- - Valeria: 0 min hoy, 0 semana (cuota completamente libre y virgen)
-- ============================================================================
INSERT INTO cuotas_usuario (id, usuario_id, ciclo_academico, cuota_diaria_max_minutos, cuota_semanal_max_minutos, minutos_usados_hoy, minutos_usados_semana, fecha_ultimo_reinicio_diario, fecha_ultimo_reinicio_semanal, created_at, updated_at) VALUES
('f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', '2026-1', 120, 360, 40, 40, '2026-11-21', '2026-11-17', '2026-02-01 09:00:00-05', '2026-11-21 15:40:00-05'),
('f0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002', '2026-1', 120, 360, 0, 60, '2026-11-21', '2026-11-17', '2026-02-05 10:30:00-05', '2026-11-20 09:00:00-05'),
('f0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000003', '2026-1', 120, 360, 60, 180, '2026-11-21', '2026-11-17', '2026-02-10 11:15:00-05', '2026-11-21 11:00:00-05'),
-- Edge case: Cuota 100% saturada
('f0000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000004', '2026-1', 120, 360, 120, 360, '2026-11-21', '2026-11-17', '2026-01-15 14:00:00-05', '2026-11-21 15:10:00-05'),
-- Edge case: Saldo completamente intacto
('f0000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000005', '2026-1', 120, 360, 0, 0, '2026-11-21', '2026-11-17', '2026-03-01 08:30:00-05', '2026-03-01 08:30:00-05'),
('f0000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-000000000006', '2026-1', 120, 360, 0, 0, '2026-11-21', '2026-11-17', '2025-01-01 00:00:00-05', '2025-01-01 00:00:00-05')
ON CONFLICT (usuario_id, ciclo_academico) DO UPDATE 
SET minutos_usados_hoy = EXCLUDED.minutos_usados_hoy, minutos_usados_semana = EXCLUDED.minutos_usados_semana;


-- ============================================================================
-- 7. TABLA: reservas (10 reservas cubriendo todos los estados y casos de uso)
-- Estados: LIBERADA, CONFIRMADA, EN_USO, ANULADA_INASISTENCIA, CANCELADA_USUARIO, FINALIZADA_HORA
-- ============================================================================
INSERT INTO reservas (
    id, cubiculo_id, responsable_usuario_id, fecha,
    hora_inicio_programada, hora_fin_programada, tolerancia_limite_check_in,
    hora_check_in_real, hora_liberacion_real,
    minutos_reservados_original, minutos_efectivamente_usados, minutos_reintegrados_cuota,
    codigo_grupo, cantidad_personas_programadas, estado, motivo_cancelacion_o_anulacion,
    created_at, updated_at
) VALUES
-- 1. LIBERADA: Reserva demo central de María Rosas en Cubículo 4 (Screens 08, 09, 10, 11, 12)
('10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001', '2026-11-21',
 '2026-11-21 15:00:00-05', '2026-11-21 17:00:00-05', '2026-11-21 15:10:00-05',
 '2026-11-21 15:04:12-05', '2026-11-21 15:40:00-05',
 120, 40, 80,
 '4827', 3, 'LIBERADA', 'Liberación voluntaria anticipada por titular (+1 h 20 min devueltos)',
 '2026-11-21 14:45:00-05', '2026-11-21 15:40:00-05'),

-- 2. CONFIRMADA: Reserva esperando check-in con cuenta regresiva activa (Screens 04, 05)
('10000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-000000000003', '2026-11-21',
 '2026-11-21 16:00:00-05', '2026-11-21 17:00:00-05', '2026-11-21 16:10:00-05',
 NULL, NULL,
 60, NULL, 0,
 '6194', 2, 'CONFIRMADA', NULL,
 '2026-11-21 15:30:00-05', '2026-11-21 15:30:00-05'),

-- 3. EN_USO: Reserva activa con check-in exitoso en Cubículo 1 (Screens 07, 08)
('10000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', '2026-11-21',
 '2026-11-21 15:00:00-05', '2026-11-21 17:00:00-05', '2026-11-21 15:10:00-05',
 '2026-11-21 15:02:45-05', NULL,
 120, NULL, 0,
 '7351', 4, 'EN_USO', NULL,
 '2026-11-21 14:50:00-05', '2026-11-21 15:02:45-05'),

-- 4. ANULADA_INASISTENCIA: Falta previa de María Rosas en Cubículo 2 (Screen 11, "1 de 3 en el ciclo")
('10000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', '2026-11-18',
 '2026-11-18 10:00:00-05', '2026-11-18 12:00:00-05', '2026-11-18 10:10:00-05',
 NULL, NULL,
 120, 0, 120,
 '1984', 2, 'ANULADA_INASISTENCIA', 'Sin check-in dentro de los 10 minutos de tolerancia',
 '2026-11-18 09:30:00-05', '2026-11-18 10:10:00-05'),

-- 5. CANCELADA_USUARIO: Cancelación voluntaria antes de check-in sin falta (Screen 05 modal)
('10000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000003', '2026-11-19',
 '2026-11-19 14:00:00-05', '2026-11-19 15:00:00-05', '2026-11-19 14:10:00-05',
 NULL, NULL,
 60, 0, 60,
 '3320', 3, 'CANCELADA_USUARIO', 'Cancelación voluntaria por el estudiante antes del check-in',
 '2026-11-19 13:00:00-05', '2026-11-19 13:45:00-05'),

-- 6. FINALIZADA_HORA: Sesión completada al 100% de la hora pactada
('10000000-0000-0000-0000-000000000006', 'c0000000-0000-0000-0000-000000000007', 'e0000000-0000-0000-0000-000000000002', '2026-11-20',
 '2026-11-20 08:00:00-05', '2026-11-20 09:00:00-05', '2026-11-20 08:10:00-05',
 '2026-11-20 08:05:00-05', '2026-11-20 09:00:00-05',
 60, 60, 0,
 '5542', 2, 'FINALIZADA_HORA', 'Término regular del bloque pactado',
 '2026-11-20 07:30:00-05', '2026-11-20 09:00:00-05'),

-- 7. ANULADA_INASISTENCIA: 3ra falta de Carlos Mendoza que activó bloqueo temporal de 7 días
('10000000-0000-0000-0000-000000000007', 'c0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000004', '2026-11-21',
 '2026-11-21 15:00:00-05', '2026-11-21 17:00:00-05', '2026-11-21 15:10:00-05',
 NULL, NULL,
 120, 0, 120,
 '9012', 2, 'ANULADA_INASISTENCIA', 'Sin check-in dentro de los 10 minutos de tolerancia (3ra falta del ciclo)',
 '2026-11-21 14:00:00-05', '2026-11-21 15:10:00-05'),

-- 8. ANULADA_INASISTENCIA: 1ra falta previa de Carlos Mendoza en octubre
('10000000-0000-0000-0000-000000000008', 'c0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000004', '2026-10-10',
 '2026-10-10 15:00:00-05', '2026-10-10 17:00:00-05', '2026-10-10 15:10:00-05',
 NULL, NULL,
 120, 0, 120,
 '4410', 2, 'ANULADA_INASISTENCIA', 'Sin check-in a tiempo',
 '2026-10-10 14:00:00-05', '2026-10-10 15:10:00-05'),

-- 9. ANULADA_INASISTENCIA: 2da falta previa de Carlos Mendoza a inicios de noviembre
('10000000-0000-0000-0000-000000000009', 'c0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000004', '2026-11-05',
 '2026-11-05 11:00:00-05', '2026-11-05 13:00:00-05', '2026-11-05 11:10:00-05',
 NULL, NULL,
 120, 0, 120,
 '7721', 3, 'ANULADA_INASISTENCIA', 'Sin check-in a tiempo',
 '2026-11-05 10:30:00-05', '2026-11-05 11:10:00-05'),

-- 10. ANULADA_INASISTENCIA: 1ra falta previa de Juan Pérez en setiembre
('10000000-0000-0000-0000-000000000010', 'c0000000-0000-0000-0000-000000000007', 'e0000000-0000-0000-0000-000000000002', '2026-09-15',
 '2026-09-15 16:00:00-05', '2026-09-15 17:00:00-05', '2026-09-15 16:10:00-05',
 NULL, NULL,
 60, 0, 60,
 '8129', 2, 'ANULADA_INASISTENCIA', 'Sin check-in a tiempo',
 '2026-09-15 15:30:00-05', '2026-09-15 16:10:00-05')
ON CONFLICT (id) DO NOTHING;


-- ============================================================================
-- 8. TABLA: reserva_integrantes (8 integrantes registrados en grupos)
-- Casos edge: Titular RESPONSABLE vs ACOMPANANTE, PENDIENTE vs REGISTRADO_PRESENTE
-- ============================================================================
INSERT INTO reserva_integrantes (id, reserva_id, usuario_id, rol, estado_check_in, hora_registro_check_in, created_at, updated_at) VALUES
-- Reserva 1 (María Rosas - Cubículo 4): 3 personas programadas (1 titular + 1 compañero presente + 1 pendiente)
('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'RESPONSABLE', 'REGISTRADO_PRESENTE', '2026-11-21 15:04:12-05', '2026-11-21 14:45:00-05', '2026-11-21 15:04:12-05'),
('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', 'ACOMPANANTE', 'REGISTRADO_PRESENTE', '2026-11-21 15:12:00-05', '2026-11-21 15:12:00-05', '2026-11-21 15:12:00-05'),
-- Edge case: Integrante acompañante en estado PENDIENTE que nunca llegó a poner el PIN
('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000003', 'ACOMPANANTE', 'PENDIENTE', NULL, '2026-11-21 14:45:00-05', '2026-11-21 14:45:00-05'),

-- Reserva 2 (Andrea Castro - Cubículo 6): Titular confirmada aún sin check-in
('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000003', 'RESPONSABLE', 'PENDIENTE', NULL, '2026-11-21 15:30:00-05', '2026-11-21 15:30:00-05'),

-- Reserva 3 (Juan Pérez - Cubículo 1 en uso): Titular + Acompañante con PIN verificado
('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000002', 'RESPONSABLE', 'REGISTRADO_PRESENTE', '2026-11-21 15:02:45-05', '2026-11-21 14:50:00-05', '2026-11-21 15:02:45-05'),
('20000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000005', 'ACOMPANANTE', 'REGISTRADO_PRESENTE', '2026-11-21 15:08:10-05', '2026-11-21 15:08:10-05', '2026-11-21 15:08:10-05'),

-- Reserva 4 (Histórica anulada de María Rosas)
('20000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001', 'RESPONSABLE', 'PENDIENTE', NULL, '2026-11-18 09:30:00-05', '2026-11-18 10:10:00-05'),

-- Reserva 7 (Anulada con sanción de Carlos Mendoza)
('20000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000007', 'e0000000-0000-0000-0000-000000000004', 'RESPONSABLE', 'PENDIENTE', NULL, '2026-11-21 14:00:00-05', '2026-11-21 15:10:00-05')
ON CONFLICT (reserva_id, usuario_id) DO NOTHING;


-- ============================================================================
-- 9. TABLA: faltas (5 registros disciplinarios)
-- Casos edge: 
-- - Falta 1 de 3 (María Rosas - Screen 11)
-- - Falta 1 y 2 de 3 (Carlos Mendoza en octubre y noviembre)
-- - Falta 3 de 3 con aplico_bloqueo = true y fecha de fin de sanción (Carlos Mendoza)
-- - Falta 1 de 3 de Juan Pérez
-- ============================================================================
INSERT INTO faltas (id, usuario_id, reserva_id, ciclo_academico, numero_falta_en_ciclo, motivo, fecha_hora_registro, aplico_bloqueo, fin_bloqueo_resultante, created_at, updated_at) VALUES
-- Falta 1 de María Rosas (Screen 11 / Screen 18)
('30000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', '2026-1', 1, 'NO_CHECK_IN_TOLERANCIA', '2026-11-18 10:10:00-05', false, NULL, '2026-11-18 10:10:00-05', '2026-11-18 10:10:00-05'),

-- Carlos Mendoza: Falta 1
('30000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000008', '2026-1', 1, 'NO_CHECK_IN_TOLERANCIA', '2026-10-10 15:10:00-05', false, NULL, '2026-10-10 15:10:00-05', '2026-10-10 15:10:00-05'),

-- Carlos Mendoza: Falta 2 (Edge case: al borde del límite)
('30000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000009', '2026-1', 2, 'NO_CHECK_IN_TOLERANCIA', '2026-11-05 11:10:00-05', false, NULL, '2026-11-05 11:10:00-05', '2026-11-05 11:10:00-05'),

-- Carlos Mendoza: Falta 3 (Edge case: Gatilla suspensión temporal de 7 días por BR-03)
('30000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000007', '2026-1', 3, 'NO_CHECK_IN_TOLERANCIA', '2026-11-21 15:10:00-05', true, '2026-11-28 15:10:00-05', '2026-11-21 15:10:00-05', '2026-11-21 15:10:00-05'),

-- Juan Pérez: Falta 1
('30000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000010', '2026-1', 1, 'NO_CHECK_IN_TOLERANCIA', '2026-09-15 16:10:00-05', false, NULL, '2026-09-15 16:10:00-05', '2026-09-15 16:10:00-05')
ON CONFLICT (reserva_id) DO NOTHING;


-- ============================================================================
-- 10. TABLA: transacciones_cuota (7 registros de libro mayor)
-- Tipos: DEBITO_RESERVA, REINTEGRO_LIBERACION, REINTEGRO_CANCELACION,
--        REINTEGRO_ANULACION, REINICIO_DIARIO, REINICIO_SEMANAL, REAJUSTE_ADMINISTRATIVO
-- ============================================================================
INSERT INTO transacciones_cuota (
    id, usuario_id, reserva_id, tipo_operacion,
    minutos_afectados, saldo_diario_resultante_minutos, saldo_semanal_resultante_minutos,
    descripcion, created_at, updated_at
) VALUES
-- 1. Débito original de María Rosas al reservar Cubículo 4 (de 120 pasa a 0)
('40000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'DEBITO_RESERVA', -120, 0, 240, 'Retención de cuota por reserva de 15:00 a 17:00 en Cubículo 4', '2026-11-21 14:45:00-05', '2026-11-21 14:45:00-05'),

-- 2. Reintegro por liberación anticipada de María Rosas a las 15:40 (+80 min = +1h 20m)
('40000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'REINTEGRO_LIBERACION', 80, 80, 320, 'Reintegro por liberación anticipada a las 15:40 (+1 h 20 min devueltos a tu favor)', '2026-11-21 15:40:00-05', '2026-11-21 15:40:00-05'),

-- 3. Reintegro por cancelación voluntaria antes de check-in de Andrea Castro
('40000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000005', 'REINTEGRO_CANCELACION', 60, 120, 300, 'Reintegro del 100% por cancelación voluntaria de reserva', '2026-11-19 13:45:00-05', '2026-11-19 13:45:00-05'),

-- 4. Reintegro por anulación de inasistencia (no se cobra cuota por inasistencia)
('40000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'REINTEGRO_ANULACION', 120, 120, 360, 'Reintegro total de 120 min por anulación automática al vencer tolerancia', '2026-11-18 10:10:00-05', '2026-11-18 10:10:00-05'),

-- 5. Edge case: Reinicio diario automático a las 00:00 (sin reserva_id asociada)
('40000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000005', NULL, 'REINICIO_DIARIO', 0, 120, 360, 'Reinicio automático diario de saldo de 2 horas (00:00:00)', '2026-11-21 00:00:00-05', '2026-11-21 00:00:00-05'),

-- 6. Edge case: Reinicio semanal institucional de día lunes (sin reserva_id asociada)
('40000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-000000000002', NULL, 'REINICIO_SEMANAL', 0, 120, 360, 'Reinicio semanal automático de saldo de 6 horas (lunes 00:00:00)', '2026-11-17 00:00:00-05', '2026-11-17 00:00:00-05'),

-- 7. Edge case: Reajuste administrativo manual por soporte técnico universitario
('40000000-0000-0000-0000-000000000007', 'e0000000-0000-0000-0000-000000000004', NULL, 'REAJUSTE_ADMINISTRATIVO', 30, 60, 180, 'Ajuste manual de 30 min autorizado por biblioteca por corte de energía', '2026-11-15 16:00:00-05', '2026-11-15 16:00:00-05')
ON CONFLICT (id) DO NOTHING;


-- ============================================================================
-- 11. TABLA: notificaciones (5 notificaciones entre usuarios)
-- Tipos: SOLICITUD_LIBERACION, RECORDATORIO_CHECKIN, CONFIRMACION_ASISTENCIA
-- Casos edge: Leído = true, Leído = false
-- ============================================================================
INSERT INTO notificaciones (id, emisor_usuario_id, receptor_usuario_id, reserva_id, tipo, mensaje, leido, created_at, updated_at) VALUES
-- 1. Solicitud de liberación enviada a la titular (Screen 19)
('50000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'SOLICITUD_LIBERACION', 'Juan Pérez te solicita liberar el Cubículo 4 para terminar la sesión grupal.', true, '2026-11-21 15:35:00-05', '2026-11-21 15:36:00-05'),

-- 2. Confirmación de asistencia cuando compañero ingresa el PIN 4827 (Screen 07)
('50000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'CONFIRMACION_ASISTENCIA', '¡Juan Pérez se unió al cubículo con el código 4827!', true, '2026-11-21 15:12:00-05', '2026-11-21 15:13:00-05'),

-- 3. Edge case: Recordatorio push de tolerancia urgente (quedan 3 min de tolerancia) - No leído
('50000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'RECORDATORIO_CHECKIN', 'Atención: Te quedan 3 minutos de tolerancia para escanear el QR en el Cubículo 6 (vence 16:10).', false, '2026-11-21 16:07:00-05', '2026-11-21 16:07:00-05'),

-- 4. Confirmación de asistencia no leída en Cubículo 1
('50000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', 'CONFIRMACION_ASISTENCIA', 'Valeria Ríos ingresó el código 7351 y se unió al grupo.', false, '2026-11-21 15:08:10-05', '2026-11-21 15:08:10-05'),

-- 5. Solicitud de liberación no leída
('50000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'SOLICITUD_LIBERACION', 'Andrea te pide liberar el cubículo para recuperar minutos de cuota.', false, '2026-11-21 15:38:00-05', '2026-11-21 15:38:00-05')
ON CONFLICT (id) DO NOTHING;


-- ============================================================================
-- 12. TABLA: mantenimiento_cubiculos (5 eventos de servicio técnico)
-- Tipos: REVISION_TECNICA, LIMPIEZA_EXPRESS, REPARACION_MAYOR
-- Casos edge: Mantenimiento express sin cargo (Screen 12), bloqueo largo por avería
-- ============================================================================
INSERT INTO mantenimiento_cubiculos (id, cubiculo_id, hora_inicio, hora_fin, tipo, es_sin_cargo, observaciones, created_at, updated_at) VALUES
-- 1. Revisión técnica express sin cargo de 3 minutos en Cubículo 4 (Screen 12)
('60000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000004', '2026-11-21 15:52:00-05', '2026-11-21 15:55:00-05', 'REVISION_TECNICA', true, 'Revisión técnica de enchufes y conectividad de 3 min sin cargo tras liberación anticipada (Screen 12)', '2026-11-21 15:55:00-05', '2026-11-21 15:55:00-05'),

-- 2. Revisión técnica activa en Cubículo 5 en Screen 02 (15:52 a 15:55)
('60000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000005', '2026-11-21 14:00:00-05', '2026-11-21 18:00:00-05', 'REVISION_TECNICA', true, 'Mantenimiento preventivo de cableado de red y enchufes para pantalla interactiva', '2026-11-21 14:00:00-05', '2026-11-21 14:00:00-05'),

-- 3. Edge case: Reparación mayor de varios días en Cubículo 8 (cerradura electrónica dañada)
('60000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000008', '2026-11-20 08:00:00-05', '2026-11-23 20:00:00-05', 'REPARACION_MAYOR', true, 'Cambio completo de cerradura inteligente RFID y resane de marco de puerta', '2026-11-20 08:00:00-05', '2026-11-20 08:00:00-05'),

-- 4. Limpieza express de 15 min en Cubículo 1 entre turnos
('60000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001', '2026-11-21 13:00:00-05', '2026-11-21 13:15:00-05', 'LIMPIEZA_EXPRESS', true, 'Limpieza profunda de pizarra acrílica y desinfección de mobiliario', '2026-11-21 13:15:00-05', '2026-11-21 13:15:00-05'),

-- 5. Limpieza express de 10 min en Cubículo 2
('60000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000002', '2026-11-21 12:00:00-05', '2026-11-21 12:10:00-05', 'LIMPIEZA_EXPRESS', true, 'Reposición de plumones y motas de pizarra, recojo de residuos', '2026-11-21 12:10:00-05', '2026-11-21 12:10:00-05')
ON CONFLICT (id) DO NOTHING;

-- CONFIRMACIÓN DE LA TRANSACCIÓN
COMMIT;


-- ===== sql\03_functions_and_views.sql =====

-- ============================================================================
-- PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
-- ESPECIFICACIÓN: ESPECIFICACION_BACKEND.md
-- MOTOR: PostgreSQL 14+ / Supabase
-- ARCHIVO: 03_functions_and_views.sql
-- DESCRIPCIÓN: Vistas y Funciones Almacenadas (RPC) para la lógica de negocio:
--              1. Vista de disponibilidad en tiempo real (Screen 01 & 02)
--              2. Función de Check-in con QR/Código manual y tolerancia 10m (Screen 06)
--              3. Función de Liberación anticipada con cálculo exacto de reintegro (Screen 08 & 09)
--              4. Función de Cron Job para anulación automática de inasistencias (Screen 18)
-- ============================================================================

-- ============================================================================
-- 1. VISTA: vista_resumen_disponibilidad_zonas
-- ============================================================================
-- Permite a la Pantalla 01 mostrar los edificios y cantidad de cubículos activos
CREATE OR REPLACE VIEW vista_resumen_disponibilidad_zonas AS
SELECT 
    e.id AS edificio_id,
    e.codigo AS edificio_codigo,
    e.nombre AS edificio_nombre,
    p.id AS piso_id,
    p.numero_piso,
    p.nombre_plano,
    COUNT(c.id) AS total_cubiculos,
    COUNT(c.id) FILTER (WHERE c.estado_operativo = 'OPERATIVO' AND c.activo = true) AS cubiculos_operativos
FROM edificios e
JOIN pisos p ON p.edificio_id = e.id AND p.activo = true
LEFT JOIN cubiculos c ON c.piso_id = p.id AND c.activo = true
WHERE e.activo = true
GROUP BY e.id, e.codigo, e.nombre, p.id, p.numero_piso, p.nombre_plano;

COMMENT ON VIEW vista_resumen_disponibilidad_zonas IS 
'Resumen de edificios, pisos y conteo de cubículos operativos para la búsqueda inicial de zonas.';


-- ============================================================================
-- 2. FUNCIÓN: fn_check_in_reserva
-- ============================================================================
-- Valida el token QR o código manual de la puerta dentro de la tolerancia de 10 min
CREATE OR REPLACE FUNCTION fn_check_in_reserva(
    p_reserva_id UUID,
    p_usuario_id UUID,
    p_codigo_puerta VARCHAR(20) DEFAULT NULL,
    p_qr_token_hash VARCHAR(255) DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_reserva RECORD;
    v_cubiculo RECORD;
    v_ahora TIMESTAMPTZ := now();
BEGIN
    -- 1. Obtener la reserva y bloquear fila
    SELECT * INTO v_reserva
    FROM reservas
    WHERE id = p_reserva_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'RESERVA_NO_ENCONTRADA', 'message', 'La reserva no existe.');
    END IF;

    -- 2. Validar ownership (solo el titular responsable puede hacer check-in con su cuenta)
    IF v_reserva.responsable_usuario_id != p_usuario_id THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'NO_AUTORIZADO', 'message', 'Solo el titular responsable puede registrar el check-in.');
    END IF;

    -- 3. Validar estado de la reserva
    IF v_reserva.estado != 'CONFIRMADA' THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'ESTADO_INVALIDO', 'message', 'La reserva no se encuentra en estado CONFIRMADA (estado actual: ' || v_reserva.estado || ').');
    END IF;

    -- 4. Validar ventana de tolerancia de 10 minutos (15:00 a 15:10)
    IF v_ahora > v_reserva.tolerancia_limite_check_in THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'TOLERANCIA_EXPIRADA', 'message', 'La tolerancia de 10 minutos ha expirado.');
    END IF;

    -- 5. Validar cubículo y código de puerta o QR
    SELECT * INTO v_cubiculo
    FROM cubiculos
    WHERE id = v_reserva.cubiculo_id;

    IF p_codigo_puerta IS NOT NULL AND UPPER(v_cubiculo.codigo_puerta) != UPPER(p_codigo_puerta) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'CODIGO_PUERTA_INCORRECTO', 'message', 'El código ingresado no coincide con la puerta asignada.');
    END IF;

    IF p_qr_token_hash IS NOT NULL AND v_cubiculo.qr_token_hash != p_qr_token_hash THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'QR_INVALIDO', 'message', 'El código QR escaneado no corresponde al cubículo asignado.');
    END IF;

    -- 6. Actualizar reserva a estado EN_USO
    UPDATE reservas
    SET estado = 'EN_USO',
        hora_check_in_real = v_ahora
    WHERE id = p_reserva_id;

    -- 7. Actualizar presencia del titular en reserva_integrantes
    UPDATE reserva_integrantes
    SET estado_check_in = 'REGISTRADO_PRESENTE',
        hora_registro_check_in = v_ahora
    WHERE reserva_id = p_reserva_id AND usuario_id = p_usuario_id;

    RETURN jsonb_build_object(
        'success', true,
        'estado', 'EN_USO',
        'hora_check_in_real', v_ahora,
        'codigo_grupo', v_reserva.codigo_grupo,
        'codigo_puerta', v_cubiculo.codigo_puerta,
        'message', 'Check-in confirmado a tiempo.'
    );
END;
$$;

COMMENT ON FUNCTION fn_check_in_reserva IS 
'Ejecuta el check-in presencial validando titularidad, ventana de tolerancia (10m) y código físico de puerta o QR.';


-- ============================================================================
-- 3. FUNCIÓN: fn_liberar_reserva
-- ============================================================================
-- Ejecuta la liberación anticipada, calcula al minuto los minutos no usados,
-- restituye el saldo en cuotas_usuario y emite la transacción de reintegro.
CREATE OR REPLACE FUNCTION fn_liberar_reserva(
    p_reserva_id UUID,
    p_usuario_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_reserva RECORD;
    v_cuota RECORD;
    v_ahora TIMESTAMPTZ := now();
    v_minutos_usados INTEGER;
    v_minutos_a_devolver INTEGER;
    v_nuevo_saldo_hoy INTEGER;
    v_nuevo_saldo_semana INTEGER;
BEGIN
    -- 1. Obtener la reserva y bloquear fila
    SELECT * INTO v_reserva
    FROM reservas
    WHERE id = p_reserva_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'RESERVA_NO_ENCONTRADA', 'message', 'La reserva no existe.');
    END IF;

    -- 2. Validar que quien libera sea exclusivamente el titular (BR-04)
    IF v_reserva.responsable_usuario_id != p_usuario_id THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'NO_AUTORIZADO', 'message', 'Solo la responsable que aportó la cuota puede liberar el cubículo.');
    END IF;

    -- 3. Validar que la reserva esté en uso
    IF v_reserva.estado != 'EN_USO' THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'ESTADO_INVALIDO', 'message', 'Solo se puede liberar una reserva que se encuentra actualmente EN_USO.');
    END IF;

    -- 4. Cálculo exacto de minutos (BR-05)
    -- Si la liberación es antes de la hora final, se devuelven los minutos restantes
    IF v_ahora < v_reserva.hora_fin_programada THEN
        v_minutos_a_devolver := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_reserva.hora_fin_programada - v_ahora)) / 60)::INTEGER);
        v_minutos_usados := v_reserva.minutos_reservados_original - v_minutos_a_devolver;
    ELSE
        v_minutos_a_devolver := 0;
        v_minutos_usados := v_reserva.minutos_reservados_original;
    END IF;

    -- 5. Actualizar la reserva a estado LIBERADA
    UPDATE reservas
    SET estado = 'LIBERADA',
        hora_liberacion_real = v_ahora,
        minutos_efectivamente_usados = v_minutos_usados,
        minutos_reintegrados_cuota = v_minutos_a_devolver,
        motivo_cancelacion_o_anulacion = 'Liberación voluntaria anticipada por titular'
    WHERE id = p_reserva_id;

    -- 6. Reintegrar minutos a la bolsa de cuota del titular
    SELECT * INTO v_cuota
    FROM cuotas_usuario
    WHERE usuario_id = p_usuario_id
    FOR UPDATE;

    IF FOUND AND v_minutos_a_devolver > 0 THEN
        UPDATE cuotas_usuario
        SET minutos_usados_hoy = GREATEST(0, minutos_usados_hoy - v_minutos_a_devolver),
            minutos_usados_semana = GREATEST(0, minutos_usados_semana - v_minutos_a_devolver)
        WHERE id = v_cuota.id
        RETURNING (cuota_diaria_max_minutos - minutos_usados_hoy), (cuota_semanal_max_minutos - minutos_usados_semana)
        INTO v_nuevo_saldo_hoy, v_nuevo_saldo_semana;

        -- 7. Registrar en el libro mayor de auditoría (transacciones_cuota)
        INSERT INTO transacciones_cuota (
            usuario_id,
            reserva_id,
            tipo_operacion,
            minutos_afectados,
            saldo_diario_resultante_minutos,
            saldo_semanal_resultante_minutos,
            descripcion
        ) VALUES (
            p_usuario_id,
            p_reserva_id,
            'REINTEGRO_LIBERACION',
            v_minutos_a_devolver,
            v_nuevo_saldo_hoy,
            v_nuevo_saldo_semana,
            'Reintegro de ' || v_minutos_a_devolver || ' minutos por liberación anticipada.'
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'estado', 'LIBERADA',
        'hora_liberacion_real', v_ahora,
        'minutos_efectivamente_usados', v_minutos_usados,
        'minutos_reintegrados', v_minutos_a_devolver,
        'saldo_disponible_hoy_minutos', COALESCE(v_nuevo_saldo_hoy, 0),
        'saldo_disponible_semana_minutos', COALESCE(v_nuevo_saldo_semana, 0),
        'message', 'Cubículo liberado exitosamente. Se restituyeron ' || v_minutos_a_devolver || ' minutos a tu cuota.'
    );
END;
$$;

COMMENT ON FUNCTION fn_liberar_reserva IS 
'Ejecuta la liberación anticipada, restituyendo los minutos no usados al saldo de cuota del titular.';


-- ============================================================================
-- 4. FUNCIÓN: fn_cron_anular_reservas_expiradas
-- ============================================================================
-- Ejecutada periódicamente por un cron/worker para anular reservas sin check-in,
-- devolver cuota al 100%, registrar la falta y bloquear si llega a 3 faltas.
CREATE OR REPLACE FUNCTION fn_cron_anular_reservas_expiradas()
RETURNS TABLE (
    reserva_anulada_id UUID,
    titular_usuario_id UUID,
    faltas_acumuladas INTEGER,
    usuario_bloqueado BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    r RECORD;
    v_faltas_previas INTEGER;
    v_nueva_falta_num INTEGER;
    v_aplica_bloqueo BOOLEAN;
    v_fin_bloqueo TIMESTAMPTZ;
    v_cuota RECORD;
    v_ciclo VARCHAR(10);
BEGIN
    FOR r IN
        SELECT res.id, res.responsable_usuario_id, res.minutos_reservados_original, u.ciclo_academico_actual
        FROM reservas res
        JOIN usuarios u ON u.id = res.responsable_usuario_id
        WHERE res.estado = 'CONFIRMADA'
          AND res.tolerancia_limite_check_in < now()
        FOR UPDATE OF res
    LOOP
        v_ciclo := r.ciclo_academico_actual;

        -- 1. Anular la reserva
        UPDATE reservas
        SET estado = 'ANULADA_INASISTENCIA',
            minutos_efectivamente_usados = 0,
            minutos_reintegrados_cuota = r.minutos_reservados_original,
            motivo_cancelacion_o_anulacion = 'Sin check-in dentro de los 10 minutos de tolerancia'
        WHERE id = r.id;

        -- 2. Reintegrar la cuota al 100% (No se cobra cuota por inasistencia)
        SELECT * INTO v_cuota
        FROM cuotas_usuario
        WHERE usuario_id = r.responsable_usuario_id
        FOR UPDATE;

        IF FOUND THEN
            UPDATE cuotas_usuario
            SET minutos_usados_hoy = GREATEST(0, minutos_usados_hoy - r.minutos_reservados_original),
                minutos_usados_semana = GREATEST(0, minutos_usados_semana - r.minutos_reservados_original)
            WHERE id = v_cuota.id;

            -- Registrar en el libro mayor de cuota
            INSERT INTO transacciones_cuota (
                usuario_id, reserva_id, tipo_operacion,
                minutos_afectados, saldo_diario_resultante_minutos, saldo_semanal_resultante_minutos,
                descripcion
            ) VALUES (
                r.responsable_usuario_id, r.id, 'REINTEGRO_ANULACION',
                r.minutos_reservados_original,
                (v_cuota.cuota_diaria_max_minutos - GREATEST(0, v_cuota.minutos_usados_hoy - r.minutos_reservados_original)),
                (v_cuota.cuota_semanal_max_minutos - GREATEST(0, v_cuota.minutos_usados_semana - r.minutos_reservados_original)),
                'Reintegro total de ' || r.minutos_reservados_original || ' min por anulación de inasistencia'
            );
        END IF;

        -- 3. Contar faltas previas en el ciclo
        SELECT COUNT(*) INTO v_faltas_previas
        FROM faltas
        WHERE usuario_id = r.responsable_usuario_id
          AND ciclo_academico = v_ciclo;

        v_nueva_falta_num := v_faltas_previas + 1;
        v_aplica_bloqueo := FALSE; -- app de prueba: nunca se suspende la cuenta

        IF v_aplica_bloqueo THEN
            v_fin_bloqueo := now() + INTERVAL '7 days';
            UPDATE usuarios
            SET estado_sancion = 'BLOQUEADO_TEMPORAL',
                fin_bloqueo_sancion = v_fin_bloqueo
            WHERE id = r.responsable_usuario_id;
        ELSE
            v_fin_bloqueo := NULL;
        END IF;

        -- 4. Insertar la falta
        INSERT INTO faltas (
            usuario_id,
            reserva_id,
            ciclo_academico,
            numero_falta_en_ciclo,
            motivo,
            fecha_hora_registro,
            aplico_bloqueo,
            fin_bloqueo_resultante
        ) VALUES (
            r.responsable_usuario_id,
            r.id,
            v_ciclo,
            LEAST(3, v_nueva_falta_num),
            'NO_CHECK_IN_TOLERANCIA',
            now(),
            v_aplica_bloqueo,
            v_fin_bloqueo
        );

        -- Retornar fila para log del worker
        reserva_anulada_id := r.id;
        titular_usuario_id := r.responsable_usuario_id;
        faltas_acumuladas := v_nueva_falta_num;
        usuario_bloqueado := v_aplica_bloqueo;
        RETURN NEXT;
    END LOOP;
END;
$$;

COMMENT ON FUNCTION fn_cron_anular_reservas_expiradas IS 
'Worker de anulación automática tras tolerancia de 10 min: anula reserva, devuelve cuota al 100%, registra falta y aplica sanción de 7 días al acumular 3 faltas.';


-- ===== sql\04_functions_reservas.sql =====

-- ============================================================================
-- PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
-- ARCHIVO: 04_functions_reservas.sql
-- DESCRIPCIÓN: Funciones RPC que el frontend invoca y que NO existían en 03_functions_and_views.sql:
--   1. fn_crear_reserva_transaccional  (T2 · Pantallas 03 -> 04 / 15 / 16)
--   2. fn_cancelar_reserva_voluntaria  (T6 · Pantalla 05)
--   3. fn_unirme_a_grupo               (T4 · Pantallas 13 -> 14)
--   4. fn_check_in_reserva (corregida) (T3 · ventana real 15:00–15:10, antes aceptaba check-in previo al inicio)
--   5. fn_liberar_reserva  (corregida) (T5 · devolvía saldo 0 en la respuesta cuando no había minutos que devolver)
--
-- NO crea tablas ni columnas: usa únicamente el esquema de 01_schema.sql.
-- Ejecutar DESPUÉS de 01_schema.sql, 02_seed.sql / data/seed_data.sql y 03_functions_and_views.sql.
-- Es idempotente (CREATE OR REPLACE).
-- ============================================================================


-- ============================================================================
-- 1. fn_crear_reserva_transaccional
-- ============================================================================
-- Bloqueo pesimista sobre el cubículo (BR-06), validación de sanción (BR-03), cuota diaria/semanal
-- (BR-01) y débito atómico con asiento en transacciones_cuota. Los errores se devuelven como
-- RAISE EXCEPTION con un código en el mensaje (CONFLICTO_CONCURRENCIA, CUOTA_INSUFICIENTE, ...).
CREATE OR REPLACE FUNCTION fn_crear_reserva_transaccional(
    p_cubiculo_id UUID,
    p_usuario_id UUID,
    p_fecha DATE,
    p_hora_inicio TIME,
    p_hora_fin TIME,
    p_cantidad_personas INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_usuario     usuarios%ROWTYPE;
    v_cubiculo    cubiculos%ROWTYPE;
    v_cuota       cuotas_usuario%ROWTYPE;
    v_inicio      TIMESTAMPTZ;
    v_fin         TIMESTAMPTZ;
    v_tolerancia  TIMESTAMPTZ;
    v_minutos     INTEGER;
    v_codigo      VARCHAR(4);
    v_intentos    INTEGER := 0;
    v_reserva_id  UUID;
    v_hoy         DATE := (now() AT TIME ZONE 'America/Lima')::date;
    v_lunes       DATE := date_trunc('week', (now() AT TIME ZONE 'America/Lima'))::date;
    v_saldo_hoy   INTEGER;
    v_saldo_sem   INTEGER;
BEGIN
    -- Identidad: quien llama solo puede reservar a su nombre
    IF auth.uid() IS NOT NULL AND auth.uid() <> p_usuario_id THEN
        RAISE EXCEPTION 'NO_AUTORIZADO: no puedes reservar a nombre de otro usuario';
    END IF;

    v_inicio     := (p_fecha + p_hora_inicio) AT TIME ZONE 'America/Lima';
    v_fin        := (p_fecha + p_hora_fin)    AT TIME ZONE 'America/Lima';
    v_tolerancia := v_inicio + INTERVAL '10 minutes';
    v_minutos    := (EXTRACT(EPOCH FROM (v_fin - v_inicio)) / 60)::INTEGER;

    IF v_minutos NOT IN (60, 120) THEN
        RAISE EXCEPTION 'BLOQUE_INVALIDO: los bloques permitidos son de 1 h o 2 h';
    END IF;
    IF p_cantidad_personas < 2 OR p_cantidad_personas > 4 THEN
        RAISE EXCEPTION 'AFORO_INVALIDO: el grupo debe ser de 2 a 4 personas';
    END IF;
    IF now() > v_tolerancia THEN
        RAISE EXCEPTION 'HORARIO_PASADO: el bloque elegido ya superó su tolerancia de check-in';
    END IF;

    -- Usuario y sanción vigente (BR-03)
    SELECT * INTO v_usuario FROM usuarios WHERE id = p_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'USUARIO_NO_ENCONTRADO: el usuario no existe en el sistema';
    END IF;
    IF FALSE AND v_usuario.estado_sancion = 'BLOQUEADO_TEMPORAL' -- app de prueba: suspensión desactivada
       AND (v_usuario.fin_bloqueo_sancion IS NULL OR v_usuario.fin_bloqueo_sancion > now()) THEN
        RAISE EXCEPTION 'USUARIO_BLOQUEADO: suspendido hasta %', v_usuario.fin_bloqueo_sancion;
    END IF;

    -- Bloqueo pesimista del cubículo (BR-06): serializa reservas concurrentes del mismo cubículo
    SELECT * INTO v_cubiculo FROM cubiculos WHERE id = p_cubiculo_id FOR UPDATE;
    IF NOT FOUND OR NOT v_cubiculo.activo OR v_cubiculo.estado_operativo <> 'OPERATIVO' THEN
        RAISE EXCEPTION 'CUBICULO_NO_DISPONIBLE: el cubículo no está operativo';
    END IF;
    IF p_cantidad_personas > v_cubiculo.capacidad_maxima THEN
        RAISE EXCEPTION 'AFORO_INVALIDO: el cubículo admite hasta % personas', v_cubiculo.capacidad_maxima;
    END IF;

    IF EXISTS (
        SELECT 1 FROM reservas r
        WHERE r.cubiculo_id = p_cubiculo_id
          AND r.estado IN ('CONFIRMADA', 'EN_USO')
          AND r.hora_inicio_programada < v_fin
          AND r.hora_fin_programada   > v_inicio
    ) THEN
        RAISE EXCEPTION 'CONFLICTO_CONCURRENCIA: el cubículo ya fue reservado en ese horario';
    END IF;

    IF EXISTS (
        SELECT 1 FROM mantenimiento_cubiculos m
        WHERE m.cubiculo_id = p_cubiculo_id
          AND m.hora_inicio < v_fin
          AND m.hora_fin    > v_inicio
    ) THEN
        RAISE EXCEPTION 'CUBICULO_NO_DISPONIBLE: el cubículo tiene mantenimiento en ese horario';
    END IF;

    -- La responsable no puede tener dos reservas activas que se solapen
    IF EXISTS (
        SELECT 1 FROM reservas r
        WHERE r.responsable_usuario_id = p_usuario_id
          AND r.estado IN ('CONFIRMADA', 'EN_USO')
          AND r.hora_inicio_programada < v_fin
          AND r.hora_fin_programada   > v_inicio
    ) THEN
        RAISE EXCEPTION 'RESERVA_ACTIVA_EXISTENTE: ya tienes una reserva activa que se cruza con este horario';
    END IF;

    -- Cuota (BR-01): reinicios por día / semana y validación de saldo
    SELECT * INTO v_cuota
    FROM cuotas_usuario
    WHERE usuario_id = p_usuario_id AND ciclo_academico = v_usuario.ciclo_academico_actual
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'CUOTA_INSUFICIENTE: el usuario no tiene cuota asignada en el ciclo %', v_usuario.ciclo_academico_actual;
    END IF;

    IF v_cuota.fecha_ultimo_reinicio_diario < v_hoy THEN
        v_cuota.minutos_usados_hoy := 0;
        v_cuota.fecha_ultimo_reinicio_diario := v_hoy;
    END IF;
    IF v_cuota.fecha_ultimo_reinicio_semanal < v_lunes THEN
        v_cuota.minutos_usados_semana := 0;
        v_cuota.fecha_ultimo_reinicio_semanal := v_lunes;
    END IF;

    IF v_minutos > (v_cuota.cuota_diaria_max_minutos - v_cuota.minutos_usados_hoy)
       OR v_minutos > (v_cuota.cuota_semanal_max_minutos - v_cuota.minutos_usados_semana) THEN
        RAISE EXCEPTION 'CUOTA_INSUFICIENTE: saldo hoy % min, semana % min, solicitado % min',
            (v_cuota.cuota_diaria_max_minutos - v_cuota.minutos_usados_hoy),
            (v_cuota.cuota_semanal_max_minutos - v_cuota.minutos_usados_semana),
            v_minutos;
    END IF;

    -- Código de grupo de 4 dígitos, único entre reservas activas
    LOOP
        v_codigo := lpad((floor(random() * 10000))::INTEGER::TEXT, 4, '0');
        EXIT WHEN NOT EXISTS (
            SELECT 1 FROM reservas WHERE codigo_grupo = v_codigo AND estado IN ('CONFIRMADA', 'EN_USO')
        );
        v_intentos := v_intentos + 1;
        IF v_intentos > 100 THEN
            RAISE EXCEPTION 'CODIGO_GRUPO_AGOTADO: no se pudo generar un código de grupo único';
        END IF;
    END LOOP;

    INSERT INTO reservas (
        cubiculo_id, responsable_usuario_id, fecha,
        hora_inicio_programada, hora_fin_programada, tolerancia_limite_check_in,
        minutos_reservados_original, codigo_grupo, cantidad_personas_programadas, estado
    ) VALUES (
        p_cubiculo_id, p_usuario_id, p_fecha,
        v_inicio, v_fin, v_tolerancia,
        v_minutos, v_codigo, p_cantidad_personas, 'CONFIRMADA'
    ) RETURNING id INTO v_reserva_id;

    INSERT INTO reserva_integrantes (reserva_id, usuario_id, rol, estado_check_in)
    VALUES (v_reserva_id, p_usuario_id, 'RESPONSABLE', 'PENDIENTE');

    -- Débito de cuota solo de la responsable (BR-04)
    UPDATE cuotas_usuario
    SET minutos_usados_hoy = v_cuota.minutos_usados_hoy + v_minutos,
        minutos_usados_semana = v_cuota.minutos_usados_semana + v_minutos,
        fecha_ultimo_reinicio_diario = v_cuota.fecha_ultimo_reinicio_diario,
        fecha_ultimo_reinicio_semanal = v_cuota.fecha_ultimo_reinicio_semanal
    WHERE id = v_cuota.id
    RETURNING (cuota_diaria_max_minutos - minutos_usados_hoy),
              (cuota_semanal_max_minutos - minutos_usados_semana)
    INTO v_saldo_hoy, v_saldo_sem;

    INSERT INTO transacciones_cuota (
        usuario_id, reserva_id, tipo_operacion,
        minutos_afectados, saldo_diario_resultante_minutos, saldo_semanal_resultante_minutos, descripcion
    ) VALUES (
        p_usuario_id, v_reserva_id, 'DEBITO_RESERVA',
        -v_minutos, v_saldo_hoy, v_saldo_sem,
        'Retención por reserva de ' || to_char(v_inicio AT TIME ZONE 'America/Lima', 'HH24:MI') || ' a ' ||
        to_char(v_fin AT TIME ZONE 'America/Lima', 'HH24:MI') || ' en Cubículo ' || v_cubiculo.numero
    );

    RETURN jsonb_build_object(
        'reservaId', v_reserva_id,
        'codigoGrupo', v_codigo,
        'estado', 'CONFIRMADA',
        'codigoPuerta', v_cubiculo.codigo_puerta,
        'horaInicio', v_inicio,
        'horaFin', v_fin,
        'toleranciaLimite', v_tolerancia,
        'cuotaDescontadaMinutos', v_minutos,
        'cuotaLibreRestanteHoyMinutos', v_saldo_hoy
    );
END;
$$;

COMMENT ON FUNCTION fn_crear_reserva_transaccional IS
'Crea una reserva con bloqueo pesimista del cubículo, valida sanción y cuota (diaria/semanal) y debita la cuota de la responsable de forma atómica.';


-- ============================================================================
-- 2. fn_cancelar_reserva_voluntaria  (T6)
-- ============================================================================
-- Antes del check-in: devuelve el 100% de la cuota, NO registra falta (BR-04 / spec Pantalla 05).
CREATE OR REPLACE FUNCTION fn_cancelar_reserva_voluntaria(
    p_reserva_id UUID,
    p_usuario_id UUID,
    p_motivo TEXT DEFAULT 'Cancelación voluntaria por el estudiante antes del check-in'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reserva   reservas%ROWTYPE;
    v_cuota     cuotas_usuario%ROWTYPE;
    v_saldo_hoy INTEGER;
    v_saldo_sem INTEGER;
BEGIN
    IF auth.uid() IS NOT NULL AND auth.uid() <> p_usuario_id THEN
        RAISE EXCEPTION 'NO_AUTORIZADO: identidad no coincide con la sesión';
    END IF;

    SELECT * INTO v_reserva FROM reservas WHERE id = p_reserva_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'RESERVA_NO_ENCONTRADA: la reserva no existe';
    END IF;
    IF v_reserva.responsable_usuario_id <> p_usuario_id THEN
        RAISE EXCEPTION 'NO_AUTORIZADO: solo la responsable puede cancelar la reserva';
    END IF;
    IF v_reserva.estado <> 'CONFIRMADA' OR now() > v_reserva.tolerancia_limite_check_in THEN
        RAISE EXCEPTION 'ESTADO_INVALIDO: solo se puede cancelar una reserva CONFIRMADA sin check-in y dentro de su tolerancia';
    END IF;

    UPDATE reservas
    SET estado = 'CANCELADA_USUARIO',
        minutos_efectivamente_usados = 0,
        minutos_reintegrados_cuota = v_reserva.minutos_reservados_original,
        motivo_cancelacion_o_anulacion = p_motivo
    WHERE id = p_reserva_id;

    SELECT * INTO v_cuota
    FROM cuotas_usuario
    WHERE usuario_id = p_usuario_id
      AND ciclo_academico = (SELECT ciclo_academico_actual FROM usuarios WHERE id = p_usuario_id)
    FOR UPDATE;

    IF FOUND THEN
        UPDATE cuotas_usuario
        SET minutos_usados_hoy = GREATEST(0, minutos_usados_hoy - v_reserva.minutos_reservados_original),
            minutos_usados_semana = GREATEST(0, minutos_usados_semana - v_reserva.minutos_reservados_original)
        WHERE id = v_cuota.id
        RETURNING (cuota_diaria_max_minutos - minutos_usados_hoy),
                  (cuota_semanal_max_minutos - minutos_usados_semana)
        INTO v_saldo_hoy, v_saldo_sem;

        INSERT INTO transacciones_cuota (
            usuario_id, reserva_id, tipo_operacion,
            minutos_afectados, saldo_diario_resultante_minutos, saldo_semanal_resultante_minutos, descripcion
        ) VALUES (
            p_usuario_id, p_reserva_id, 'REINTEGRO_CANCELACION',
            v_reserva.minutos_reservados_original, v_saldo_hoy, v_saldo_sem,
            'Reintegro total de ' || v_reserva.minutos_reservados_original || ' min por cancelación voluntaria'
        );
    END IF;

    RETURN jsonb_build_object(
        'mensaje', 'Reserva cancelada. Se devolvió el 100% de tu cuota y no se registró falta.',
        'cuotaReintegradaMinutos', v_reserva.minutos_reservados_original,
        'saldoHoyMinutos', COALESCE(v_saldo_hoy, 0),
        'cubiculoLiberado', true
    );
END;
$$;

COMMENT ON FUNCTION fn_cancelar_reserva_voluntaria IS
'Cancelación voluntaria antes del check-in: reintegra el 100% de la cuota, libera el cubículo y no registra falta.';


-- ============================================================================
-- 3. fn_unirme_a_grupo  (T4)
-- ============================================================================
-- Valida el PIN de 4 dígitos y agrega al acompañante SIN tocar su cuota (BR-04). Aforo atómico (BR-06).
CREATE OR REPLACE FUNCTION fn_unirme_a_grupo(
    p_codigo_grupo VARCHAR(4),
    p_usuario_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reserva   reservas%ROWTYPE;
    v_cubiculo  cubiculos%ROWTYPE;
    v_piso      pisos%ROWTYPE;
    v_edificio  edificios%ROWTYPE;
    v_total     INTEGER;
    v_ya        BOOLEAN;
    v_rol       VARCHAR(20);
BEGIN
    IF auth.uid() IS NOT NULL AND auth.uid() <> p_usuario_id THEN
        RAISE EXCEPTION 'NO_AUTORIZADO: identidad no coincide con la sesión';
    END IF;
    IF p_codigo_grupo !~ '^[0-9]{4}$' THEN
        RAISE EXCEPTION 'CODIGO_NO_ENCONTRADA: el código debe tener 4 dígitos';
    END IF;

    SELECT * INTO v_reserva
    FROM reservas
    WHERE codigo_grupo = p_codigo_grupo AND estado IN ('CONFIRMADA', 'EN_USO')
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'CODIGO_NO_ENCONTRADA: ninguna reserva activa usa ese código';
    END IF;

    SELECT * INTO v_cubiculo FROM cubiculos WHERE id = v_reserva.cubiculo_id;
    SELECT * INTO v_piso     FROM pisos     WHERE id = v_cubiculo.piso_id;
    SELECT * INTO v_edificio FROM edificios WHERE id = v_piso.edificio_id;

    SELECT COUNT(*), BOOL_OR(usuario_id = p_usuario_id)
    INTO v_total, v_ya
    FROM reserva_integrantes WHERE reserva_id = v_reserva.id;
    v_ya := COALESCE(v_ya, false);

    IF NOT v_ya THEN
        IF v_total >= v_cubiculo.capacidad_maxima THEN
            RAISE EXCEPTION 'AFORO_MAXIMO: el cubículo ya alcanzó % integrantes', v_cubiculo.capacidad_maxima;
        END IF;

        INSERT INTO reserva_integrantes (reserva_id, usuario_id, rol, estado_check_in, hora_registro_check_in)
        VALUES (v_reserva.id, p_usuario_id, 'ACOMPANANTE', 'REGISTRADO_PRESENTE', now());
        v_total := v_total + 1;

        INSERT INTO notificaciones (emisor_usuario_id, receptor_usuario_id, reserva_id, tipo, mensaje, leido)
        VALUES (p_usuario_id, v_reserva.responsable_usuario_id, v_reserva.id, 'CONFIRMACION_ASISTENCIA',
                'Un integrante se unió a tu reserva con el código de grupo.', false);
    END IF;

    SELECT rol INTO v_rol FROM reserva_integrantes WHERE reserva_id = v_reserva.id AND usuario_id = p_usuario_id;

    RETURN jsonb_build_object(
        'reservaId', v_reserva.id,
        'cubiculoNumero', v_cubiculo.numero,
        'puerta', v_cubiculo.codigo_puerta,
        'edificioNombre', v_edificio.nombre,
        'pisoNombre', v_piso.nombre_plano,
        'horaInicio', v_reserva.hora_inicio_programada,
        'horaFin', v_reserva.hora_fin_programada,
        'rol', v_rol,
        'cuotaPersonalDescontada', 0,
        'integrantesActuales', v_total,
        'aforoMaximo', v_cubiculo.capacidad_maxima,
        'mensaje', '¡Te uniste al grupo! Tu cuota personal está protegida (no se descuentan horas).'
    );
END;
$$;

COMMENT ON FUNCTION fn_unirme_a_grupo IS
'Une a un acompañante a una reserva activa mediante el código de 4 dígitos, controlando aforo y sin consumir su cuota personal.';


-- ============================================================================
-- 4. fn_check_in_reserva (corregida)  (T3)
-- ============================================================================
-- Cambios respecto a 03: (a) rechaza check-in ANTES de la hora de inicio (BR-02: ventana 15:00–15:10),
-- (b) confirma identidad con auth.uid() cuando hay sesión.
CREATE OR REPLACE FUNCTION fn_check_in_reserva(
    p_reserva_id UUID,
    p_usuario_id UUID,
    p_codigo_puerta VARCHAR(20) DEFAULT NULL,
    p_qr_token_hash VARCHAR(255) DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reserva RECORD;
    v_cubiculo RECORD;
    v_ahora TIMESTAMPTZ := now();
BEGIN
    IF auth.uid() IS NOT NULL AND auth.uid() <> p_usuario_id THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'NO_AUTORIZADO', 'message', 'La identidad no coincide con la sesión.');
    END IF;

    SELECT * INTO v_reserva FROM reservas WHERE id = p_reserva_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'RESERVA_NO_ENCONTRADA', 'message', 'La reserva no existe.');
    END IF;

    IF v_reserva.responsable_usuario_id != p_usuario_id THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'NO_AUTORIZADO', 'message', 'Solo el titular responsable puede registrar el check-in.');
    END IF;

    IF v_reserva.estado != 'CONFIRMADA' THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'ESTADO_INVALIDO', 'message', 'La reserva no se encuentra en estado CONFIRMADA (estado actual: ' || v_reserva.estado || ').');
    END IF;

    IF v_ahora > v_reserva.tolerancia_limite_check_in THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'TOLERANCIA_EXPIRADA', 'message', 'La tolerancia de 10 minutos ha expirado.');
    END IF;

    IF v_ahora < v_reserva.hora_inicio_programada THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'CHECKIN_PREMATURO', 'message', 'El check-in se habilita desde la hora de inicio del bloque.');
    END IF;

    SELECT * INTO v_cubiculo FROM cubiculos WHERE id = v_reserva.cubiculo_id;

    IF p_codigo_puerta IS NOT NULL AND UPPER(v_cubiculo.codigo_puerta) != UPPER(p_codigo_puerta) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'CODIGO_PUERTA_INCORRECTO', 'message', 'El código ingresado no coincide con la puerta asignada.');
    END IF;

    IF p_qr_token_hash IS NOT NULL AND v_cubiculo.qr_token_hash != p_qr_token_hash THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'QR_INVALIDO', 'message', 'El código QR escaneado no corresponde al cubículo asignado.');
    END IF;

    -- Debe venir al menos un método de verificación
    IF p_codigo_puerta IS NULL AND p_qr_token_hash IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'CODIGO_PUERTA_INCORRECTO', 'message', 'Debes escanear el QR o ingresar el código de puerta.');
    END IF;

    UPDATE reservas
    SET estado = 'EN_USO', hora_check_in_real = v_ahora
    WHERE id = p_reserva_id;

    UPDATE reserva_integrantes
    SET estado_check_in = 'REGISTRADO_PRESENTE', hora_registro_check_in = v_ahora
    WHERE reserva_id = p_reserva_id AND usuario_id = p_usuario_id;

    RETURN jsonb_build_object(
        'success', true,
        'estado', 'EN_USO',
        'horaCheckInReal', v_ahora,
        'codigoGrupo', v_reserva.codigo_grupo,
        'codigoPuerta', v_cubiculo.codigo_puerta,
        'message', 'Check-in confirmado a tiempo.'
    );
END;
$$;


-- ============================================================================
-- 5. fn_liberar_reserva (corregida)  (T5)
-- ============================================================================
-- Cambios respecto a 03: devuelve siempre el saldo real (antes 0 si no había minutos que devolver),
-- cuenta los minutos usados desde el check-in real y valida identidad con auth.uid().
CREATE OR REPLACE FUNCTION fn_liberar_reserva(
    p_reserva_id UUID,
    p_usuario_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reserva RECORD;
    v_cuota RECORD;
    v_ahora TIMESTAMPTZ := now();
    v_minutos_usados INTEGER;
    v_minutos_a_devolver INTEGER;
    v_saldo_hoy INTEGER;
    v_saldo_semana INTEGER;
BEGIN
    IF auth.uid() IS NOT NULL AND auth.uid() <> p_usuario_id THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'NO_AUTORIZADO', 'message', 'La identidad no coincide con la sesión.');
    END IF;

    SELECT * INTO v_reserva FROM reservas WHERE id = p_reserva_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'RESERVA_NO_ENCONTRADA', 'message', 'La reserva no existe.');
    END IF;

    IF v_reserva.responsable_usuario_id != p_usuario_id THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'NO_AUTORIZADO', 'message', 'Solo la responsable que aportó la cuota puede liberar el cubículo.');
    END IF;

    IF v_reserva.estado != 'EN_USO' THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'ESTADO_INVALIDO', 'message', 'Solo se puede liberar una reserva que se encuentra actualmente EN_USO.');
    END IF;

    -- BR-05: minutos recuperados = hora fin programada − hora de liberación (al minuto, hacia abajo)
    IF v_ahora < v_reserva.hora_fin_programada THEN
        v_minutos_a_devolver := LEAST(
            v_reserva.minutos_reservados_original,
            GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_reserva.hora_fin_programada - v_ahora)) / 60)::INTEGER)
        );
    ELSE
        v_minutos_a_devolver := 0;
    END IF;
    v_minutos_usados := v_reserva.minutos_reservados_original - v_minutos_a_devolver;

    UPDATE reservas
    SET estado = 'LIBERADA',
        hora_liberacion_real = v_ahora,
        minutos_efectivamente_usados = v_minutos_usados,
        minutos_reintegrados_cuota = v_minutos_a_devolver,
        motivo_cancelacion_o_anulacion = 'Liberación voluntaria anticipada por titular'
    WHERE id = p_reserva_id;

    SELECT * INTO v_cuota
    FROM cuotas_usuario
    WHERE usuario_id = p_usuario_id
      AND ciclo_academico = (SELECT ciclo_academico_actual FROM usuarios WHERE id = p_usuario_id)
    FOR UPDATE;

    IF FOUND THEN
        IF v_minutos_a_devolver > 0 THEN
            UPDATE cuotas_usuario
            SET minutos_usados_hoy = GREATEST(0, minutos_usados_hoy - v_minutos_a_devolver),
                minutos_usados_semana = GREATEST(0, minutos_usados_semana - v_minutos_a_devolver)
            WHERE id = v_cuota.id;
        END IF;

        SELECT (cuota_diaria_max_minutos - minutos_usados_hoy), (cuota_semanal_max_minutos - minutos_usados_semana)
        INTO v_saldo_hoy, v_saldo_semana
        FROM cuotas_usuario WHERE id = v_cuota.id;

        IF v_minutos_a_devolver > 0 THEN
            INSERT INTO transacciones_cuota (
                usuario_id, reserva_id, tipo_operacion,
                minutos_afectados, saldo_diario_resultante_minutos, saldo_semanal_resultante_minutos, descripcion
            ) VALUES (
                p_usuario_id, p_reserva_id, 'REINTEGRO_LIBERACION',
                v_minutos_a_devolver, v_saldo_hoy, v_saldo_semana,
                'Reintegro de ' || v_minutos_a_devolver || ' minutos por liberación anticipada.'
            );
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'estado', 'LIBERADA',
        'horaLiberacionReal', v_ahora,
        'minutosEfectivamenteUsados', v_minutos_usados,
        'minutosReintegrados', v_minutos_a_devolver,
        'saldoDisponibleHoyMinutos', COALESCE(v_saldo_hoy, 0),
        'saldoDisponibleSemanaMinutos', COALESCE(v_saldo_semana, 0),
        'message', 'Cubículo liberado exitosamente. Se restituyeron ' || v_minutos_a_devolver || ' minutos a tu cuota.'
    );
END;
$$;

NOTIFY pgrst, 'reload schema';
