-- ============================================================================
-- PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
-- ESPECIFICACIÓN: ESPECIFICACION_BACKEND.md / schema.sql
-- MOTOR: PostgreSQL 14+ / Supabase
-- ARCHIVO: sql/data/reset_data.sql
-- DESCRIPCIÓN: Script para limpiar y resetear completamente la data de prueba
--              SIN ELIMINAR NI ALTERAR LAS TABLAS (preserva DDL e índices).
-- ============================================================================

-- OPCIÓN A: TRUNCATE CASCADE (Recomendada para Supabase SQL Editor)
-- Limpia todas las tablas en una sola instrucción atómica y reinicia identidades.
BEGIN;

TRUNCATE TABLE 
    mantenimiento_cubiculos,
    notificaciones,
    transacciones_cuota,
    faltas,
    reserva_integrantes,
    reservas,
    cuotas_usuario,
    cubiculos,
    pisos,
    edificios,
    horarios_bloque,
    usuarios
RESTART IDENTITY CASCADE;

COMMIT;

-- ============================================================================
-- OPCIÓN B: DELETE FROM (Alternativa segura si no se poseen permisos de TRUNCATE)
-- Descomentar el siguiente bloque en caso de que su rol de base de datos no
-- admita TRUNCATE en el entorno.
-- ============================================================================
/*
BEGIN;

-- 1. Eliminar tablas con dependencias hijas
DELETE FROM mantenimiento_cubiculos;
DELETE FROM notificaciones;
DELETE FROM transacciones_cuota;
DELETE FROM faltas;
DELETE FROM reserva_integrantes;
DELETE FROM reservas;

-- 2. Eliminar tablas intermedias
DELETE FROM cuotas_usuario;
DELETE FROM cubiculos;
DELETE FROM pisos;

-- 3. Eliminar tablas catálogo raíz sin dependencias
DELETE FROM edificios;
DELETE FROM horarios_bloque;
DELETE FROM usuarios;

COMMIT;
*/

-- ============================================================================
-- VERIFICACIÓN DE LIMPIEZA
-- ============================================================================
SELECT 
    'usuarios' AS tabla, COUNT(*) AS total_registros FROM usuarios
UNION ALL
SELECT 'cuotas_usuario', COUNT(*) FROM cuotas_usuario
UNION ALL
SELECT 'edificios', COUNT(*) FROM edificios
UNION ALL
SELECT 'pisos', COUNT(*) FROM pisos
UNION ALL
SELECT 'cubiculos', COUNT(*) FROM cubiculos
UNION ALL
SELECT 'horarios_bloque', COUNT(*) FROM horarios_bloque
UNION ALL
SELECT 'reservas', COUNT(*) FROM reservas
UNION ALL
SELECT 'reserva_integrantes', COUNT(*) FROM reserva_integrantes
UNION ALL
SELECT 'faltas', COUNT(*) FROM faltas
UNION ALL
SELECT 'transacciones_cuota', COUNT(*) FROM transacciones_cuota
UNION ALL
SELECT 'notificaciones', COUNT(*) FROM notificaciones
UNION ALL
SELECT 'mantenimiento_cubiculos', COUNT(*) FROM mantenimiento_cubiculos;
