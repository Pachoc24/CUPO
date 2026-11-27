-- Cuota de pruebas: 30 h (1800 min) por semana, sin tope diario más estricto.
-- Ejecutar en Supabase SQL Editor. No cambia el esquema, solo datos existentes.
UPDATE cuotas_usuario
SET cuota_diaria_max_minutos = 1800,
    cuota_semanal_max_minutos = 1800,
    minutos_usados_hoy = 0,
    minutos_usados_semana = 0;
-- Opcional: quitar sanciones residuales
UPDATE usuarios SET estado_sancion = 'ACTIVO', fin_bloqueo_sancion = NULL;
