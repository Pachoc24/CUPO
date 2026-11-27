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
