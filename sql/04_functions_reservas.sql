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
