-- ============================================================================
-- PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
-- ESPECIFICACIÓN: ESPECIFICACION_BACKEND.md
-- MOTOR: PostgreSQL 14+ / Supabase
-- ARCHIVO: schema.sql (Master Schema Completo)
-- DESCRIPCIÓN: Script DDL completo de creación de tipos, tablas, constraints,
--              triggers de auditoría, índices y comentarios de base de datos.
--              LISTO PARA COPIAR Y PEGAR EN EL SQL EDITOR DE SUPABASE.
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
    cuota_diaria_max_minutos INTEGER NOT NULL DEFAULT 120,
    cuota_semanal_max_minutos INTEGER NOT NULL DEFAULT 360,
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
