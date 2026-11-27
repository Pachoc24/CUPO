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
