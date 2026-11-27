-- ============================================================================
-- seed_moderacion.sql  (ARCHIVO NUEVO, complementa a seed_data.sql sin modificarlo)
-- ============================================================================
-- PROPÓSITO
--   Preparar la prueba de la Tarea T4 («Unirme a un grupo con código de 4 dígitos»)
--   con una reserva AJENA y VIGENTE, ya que las reservas de seed_data.sql están
--   fechadas el 2026-11-21 y la RPC fn_unirme_a_grupo exige una reserva activa.
--
-- QUÉ HACE
--   Inserta UNA reserva EN_USO de Juan Pérez (usuario ya existente en el seed) en el
--   Cubículo 7 (ya existente, OPERATIVO), con horario relativo a now() para que siempre
--   esté vigente, código de grupo 5208 y 1 de 4 integrantes presentes (cupo libre).
--   Solo usa tablas/columnas del esquema original (reservas, reserva_integrantes).
--
-- CÓMO USARLO (SQL Editor de Supabase, rol postgres)
--   1) Ejecutar este archivo. Es idempotente: vuelve a crear la reserva si se re-ejecuta.
--   2) En la app, con la sesión de María Rosas (mrosass@pucp.edu.pe): Escanear →
--      «Unirme con código del grupo» → ingresar 5208 → Pantalla 14.
--   3) Para limpiar: ejecutar el bloque «LIMPIEZA» al final.
--
-- NOTA: no altera cuotas_usuario. Es una reserva de demostración para pruebas con usuarios.
-- ============================================================================

BEGIN;

-- Idempotencia: elimina la reserva de demostración previa (los integrantes caen por CASCADE)
DELETE FROM reservas WHERE id = '10000000-0000-0000-0000-0000000000a1';

INSERT INTO reservas (
    id, cubiculo_id, responsable_usuario_id, fecha,
    hora_inicio_programada, hora_fin_programada, tolerancia_limite_check_in,
    hora_check_in_real, hora_liberacion_real,
    minutos_reservados_original, minutos_efectivamente_usados, minutos_reintegrados_cuota,
    codigo_grupo, cantidad_personas_programadas, estado, motivo_cancelacion_o_anulacion,
    created_at, updated_at
) VALUES (
    '10000000-0000-0000-0000-0000000000a1',
    'c0000000-0000-0000-0000-000000000007',            -- Cubículo 7 (OPERATIVO)
    'e0000000-0000-0000-0000-000000000002',            -- Juan Pérez, responsable
    (now() AT TIME ZONE 'America/Lima')::date,
    now() - interval '3 minutes',
    now() - interval '3 minutes' + interval '120 minutes',
    now() - interval '3 minutes' + interval '10 minutes',
    now() - interval '2 minutes', NULL,
    120, NULL, 0,
    '5208', 4, 'EN_USO', NULL,
    now() - interval '10 minutes', now() - interval '2 minutes'
);

INSERT INTO reserva_integrantes (reserva_id, usuario_id, rol, estado_check_in, hora_registro_check_in)
VALUES (
    '10000000-0000-0000-0000-0000000000a1',
    'e0000000-0000-0000-0000-000000000002',
    'RESPONSABLE', 'REGISTRADO_PRESENTE', now() - interval '2 minutes'
);

COMMIT;

-- ============================================================================
-- LIMPIEZA (ejecutar aparte cuando termine la sesión de pruebas)
-- ============================================================================
-- DELETE FROM reservas WHERE id = '10000000-0000-0000-0000-0000000000a1';
