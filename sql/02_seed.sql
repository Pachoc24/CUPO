-- ============================================================================
-- PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
-- ESPECIFICACIÓN: ESPECIFICACION_BACKEND.md
-- MOTOR: PostgreSQL 14+ / Supabase
-- ARCHIVO: 02_seed.sql
-- DESCRIPCIÓN: Datos iniciales de prueba y demostración basados en las pantallas
--              del flujo interactivo (CIA Piso 2, Cubículos C1-C8, Bloques, Usuario Demo).
-- ============================================================================

-- 1. EDIFICIOS
INSERT INTO edificios (id, codigo, nombre, activo) VALUES
('11111111-1111-1111-1111-111111111101', 'CIA', 'Complejo de Innovación Académica', true),
('11111111-1111-1111-1111-111111111102', 'CCSS', 'Facultad de Ciencias Sociales', true)
ON CONFLICT (codigo) DO NOTHING;

-- 2. PISOS
INSERT INTO pisos (id, edificio_id, numero_piso, nombre_plano, mapa_esquema_url, activo) VALUES
('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', 2, 'Piso 2', '/maps/cia-piso2.svg', true),
('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101', 1, 'Piso 1', '/maps/cia-piso1.svg', true),
('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111102', 1, 'Piso 1', '/maps/ccss-piso1.svg', true)
ON CONFLICT (edificio_id, numero_piso) DO NOTHING;

-- 3. CUBÍCULOS EN CIA PISO 2 (C1 a C8 según Pantalla 02 del prototipo)
INSERT INTO cubiculos (id, piso_id, numero, codigo_puerta, capacidad_maxima, capacidad_minima, equipamiento, estado_operativo, qr_token_hash, activo) VALUES
('33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222201', '1', 'CIA2-C01', 4, 2, 'Pizarra acrílica y 2 enchufes', 'OPERATIVO', 'hash_cia2_c01_token_2026', true),
('33333333-3333-3333-3333-333333333302', '22222222-2222-2222-2222-222222222201', '2', 'CIA2-C02', 4, 2, 'Pizarra acrílica y 2 enchufes', 'OPERATIVO', 'hash_cia2_c02_token_2026', true),
('33333333-3333-3333-3333-333333333303', '22222222-2222-2222-2222-222222222201', '3', 'CIA2-C03', 4, 2, 'Pizarra acrílica y 2 enchufes', 'OPERATIVO', 'hash_cia2_c03_token_2026', true),
('33333333-3333-3333-3333-333333333304', '22222222-2222-2222-2222-222222222201', '4', 'CIA2-C04', 4, 2, 'Pizarra acrílica, 2 enchufes y luz natural', 'OPERATIVO', 'hash_cia2_c04_token_2026', true),
('33333333-3333-3333-3333-333333333305', '22222222-2222-2222-2222-222222222201', '5', 'CIA2-C05', 4, 2, 'Pizarra acrílica y 2 enchufes', 'OPERATIVO', 'hash_cia2_c05_token_2026', true),
('33333333-3333-3333-3333-333333333306', '22222222-2222-2222-2222-222222222201', '6', 'CIA2-C06', 4, 2, 'Pizarra acrílica, 2 enchufes y vista al jardín', 'OPERATIVO', 'hash_cia2_c06_token_2026', true),
('33333333-3333-3333-3333-333333333307', '22222222-2222-2222-2222-222222222201', '7', 'CIA2-C07', 4, 2, 'Pizarra acrílica y 2 enchufes', 'OPERATIVO', 'hash_cia2_c07_token_2026', true),
('33333333-3333-3333-3333-333333333308', '22222222-2222-2222-2222-222222222201', '8', 'CIA2-C08', 4, 2, 'Pizarra acrílica y 2 enchufes', 'OPERATIVO', 'hash_cia2_c08_token_2026', true)
ON CONFLICT (codigo_puerta) DO NOTHING;

-- 4. HORARIOS BLOQUE ESTÁNDAR
INSERT INTO horarios_bloque (id, hora_inicio, hora_fin, duracion_minutos, activo) VALUES
('44444444-4444-4444-4444-444444444401', '15:00:00', '16:00:00', 60, true),
('44444444-4444-4444-4444-444444444402', '15:00:00', '17:00:00', 120, true),
('44444444-4444-4444-4444-444444444403', '17:30:00', '19:30:00', 120, true),
('44444444-4444-4444-4444-444444444404', '10:00:00', '12:00:00', 120, true)
ON CONFLICT DO NOTHING;

-- 5. USUARIOS DE PRUEBA
INSERT INTO usuarios (id, codigo_pucp, correo_pucp, nombres, apellidos, rol, estado_sancion, fin_bloqueo_sancion, ciclo_academico_actual) VALUES
('55555555-5555-5555-5555-555555555501', '20201234', 'mrosass@pucp.edu.pe', 'María', 'Rosas Sánchez', 'ESTUDIANTE', 'ACTIVO', NULL, '2026-1'),
('55555555-5555-5555-5555-555555555502', '20215678', 'juan.perez@pucp.edu.pe', 'Juan', 'Pérez Quispe', 'ESTUDIANTE', 'ACTIVO', NULL, '2026-1'),
('55555555-5555-5555-5555-555555555503', '20229012', 'andrea.castro@pucp.edu.pe', 'Andrea', 'Castro Morales', 'ESTUDIANTE', 'ACTIVO', NULL, '2026-1'),
('55555555-5555-5555-5555-555555555504', '10000001', 'admin.cia@pucp.edu.pe', 'Admin', 'Biblioteca CIA', 'ADMIN', 'ACTIVO', NULL, '2026-1')
ON CONFLICT (codigo_pucp) DO NOTHING;

-- 6. CUOTAS DE USUARIOS
INSERT INTO cuotas_usuario (id, usuario_id, ciclo_academico, cuota_diaria_max_minutos, cuota_semanal_max_minutos, minutos_usados_hoy, minutos_usados_semana, fecha_ultimo_reinicio_diario, fecha_ultimo_reinicio_semanal) VALUES
('66666666-6666-6666-6666-666666666601', '55555555-5555-5555-5555-555555555501', '2026-1', 1800, 1800, 40, 40, CURRENT_DATE, CURRENT_DATE),
('66666666-6666-6666-6666-666666666602', '55555555-5555-5555-5555-555555555502', '2026-1', 1800, 1800, 0, 0, CURRENT_DATE, CURRENT_DATE),
('66666666-6666-6666-6666-666666666603', '55555555-5555-5555-5555-555555555503', '2026-1', 1800, 1800, 0, 0, CURRENT_DATE, CURRENT_DATE)
ON CONFLICT (usuario_id, ciclo_academico) DO NOTHING;

-- 7. REGISTRO DE FALTA PREVIA DEMO (1 de 3 en el ciclo para María Rosas según Pantalla 11)
-- Primero creamos una reserva histórica anulada
INSERT INTO reservas (
    id, cubiculo_id, responsable_usuario_id, fecha,
    hora_inicio_programada, hora_fin_programada, tolerancia_limite_check_in,
    hora_check_in_real, hora_liberacion_real,
    minutos_reservados_original, minutos_efectivamente_usados, minutos_reintegrados_cuota,
    codigo_grupo, cantidad_personas_programadas, estado, motivo_cancelacion_o_anulacion
) VALUES (
    '77777777-7777-7777-7777-777777777701',
    '33333333-3333-3333-3333-333333333301', -- Cubículo 1
    '55555555-5555-5555-5555-555555555501', -- María Rosas
    CURRENT_DATE - INTERVAL '3 days',
    (CURRENT_DATE - INTERVAL '3 days') + TIME '10:00:00',
    (CURRENT_DATE - INTERVAL '3 days') + TIME '12:00:00',
    (CURRENT_DATE - INTERVAL '3 days') + TIME '10:10:00',
    NULL, NULL,
    120, 0, 120,
    '1234', 2, 'ANULADA_INASISTENCIA', 'Sin check-in hasta las 10:10'
) ON CONFLICT DO NOTHING;

INSERT INTO faltas (
    id, usuario_id, reserva_id, ciclo_academico,
    numero_falta_en_ciclo, motivo, fecha_hora_registro, aplico_bloqueo
) VALUES (
    '88888888-8888-8888-8888-888888888801',
    '55555555-5555-5555-5555-555555555501',
    '77777777-7777-7777-7777-777777777701',
    '2026-1',
    1,
    'NO_CHECK_IN_TOLERANCIA',
    (CURRENT_DATE - INTERVAL '3 days') + TIME '10:10:00',
    false
) ON CONFLICT (reserva_id) DO NOTHING;

-- 8. RESERVA HISTÓRICA LIBERADA (Demostrando la Pantalla 10, 11 y 12 del flujo)
INSERT INTO reservas (
    id, cubiculo_id, responsable_usuario_id, fecha,
    hora_inicio_programada, hora_fin_programada, tolerancia_limite_check_in,
    hora_check_in_real, hora_liberacion_real,
    minutos_reservados_original, minutos_efectivamente_usados, minutos_reintegrados_cuota,
    codigo_grupo, cantidad_personas_programadas, estado, motivo_cancelacion_o_anulacion
) VALUES (
    '77777777-7777-7777-7777-777777777702',
    '33333333-3333-3333-3333-333333333304', -- Cubículo 4 (CIA2-C04)
    '55555555-5555-5555-5555-555555555501', -- María Rosas
    CURRENT_DATE,
    CURRENT_DATE + TIME '15:00:00',
    CURRENT_DATE + TIME '17:00:00',
    CURRENT_DATE + TIME '15:10:00',
    CURRENT_DATE + TIME '15:04:12',
    CURRENT_DATE + TIME '15:40:00',
    120, 40, 80,
    '4827', 3, 'LIBERADA', 'Liberación voluntaria anticipada por titular'
) ON CONFLICT DO NOTHING;

-- Integrantes de la reserva liberada
INSERT INTO reserva_integrantes (id, reserva_id, usuario_id, rol, estado_check_in, hora_registro_check_in) VALUES
('99999999-9999-9999-9999-999999999901', '77777777-7777-7777-7777-777777777702', '55555555-5555-5555-5555-555555555501', 'RESPONSABLE', 'REGISTRADO_PRESENTE', CURRENT_DATE + TIME '15:04:12'),
('99999999-9999-9999-9999-999999999902', '77777777-7777-7777-7777-777777777702', '55555555-5555-5555-5555-555555555502', 'ACOMPANANTE', 'REGISTRADO_PRESENTE', CURRENT_DATE + TIME '15:12:00'),
('99999999-9999-9999-9999-999999999903', '77777777-7777-7777-7777-777777777702', '55555555-5555-5555-5555-555555555503', 'ACOMPANANTE', 'PENDIENTE', NULL)
ON CONFLICT (reserva_id, usuario_id) DO NOTHING;

-- Transacciones de cuota asociadas a la reserva
INSERT INTO transacciones_cuota (
    id, usuario_id, reserva_id, tipo_operacion,
    minutos_afectados, saldo_diario_resultante_minutos, saldo_semanal_resultante_minutos,
    descripcion, created_at
) VALUES
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '55555555-5555-5555-5555-555555555501', '77777777-7777-7777-7777-777777777702', 'DEBITO_RESERVA', -120, 0, 240, 'Retención por reserva de 15:00 a 17:00 en Cubículo 4', CURRENT_DATE + TIME '14:50:00'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '55555555-5555-5555-5555-555555555501', '77777777-7777-7777-7777-777777777702', 'REINTEGRO_LIBERACION', 80, 80, 320, 'Reintegro por liberación anticipada a las 15:40 (+1 h 20 min devueltos)', CURRENT_DATE + TIME '15:40:00')
ON CONFLICT DO NOTHING;

-- Registro de mantenimiento técnico sin cargo posterior a la liberación (Screen 12)
INSERT INTO mantenimiento_cubiculos (
    id, cubiculo_id, hora_inicio, hora_fin, tipo, es_sin_cargo, observaciones
) VALUES (
    'cccccccc-cccc-cccc-cccc-cccccccccccc',
    '33333333-3333-3333-3333-333333333304', -- Cubículo 4
    CURRENT_DATE + TIME '15:52:00',
    CURRENT_DATE + TIME '15:55:00',
    'REVISION_TECNICA',
    true,
    'Revisión preventiva de tomacorrientes y conexión eléctrica (sin cargo para los alumnos)'
) ON CONFLICT DO NOTHING;
