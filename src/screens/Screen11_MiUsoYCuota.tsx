import React, { useState, useEffect, useCallback } from 'react';
import { ReservationStatus, ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  AppIcon,
  Card,
  FieldRow,
  HelpIconButton,
  InfoBanner,
  PrimaryButton,
  ReservationStatusBadge,
  SecondaryButton,
  StateBadge,
  StateBanner,
  TextButton,
} from '../components/DesignSystem';
import {
  getUsuarioMe,
  bloqueDesdeAhora,
  duracionBloque,
  getUsuarioSanciones,
  getHistorialReservas,
  PerfilUsuarioResponse,
  SancionesResponse,
  HistorialReservaItem,
} from '../lib/supabase';

export const Screen11_MiUsoYCuota: React.FC<ScreenProps> = ({
  onNavigate,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
}) => {
  const [perfil, setPerfil] = useState<PerfilUsuarioResponse | null>(null);
  const [sanciones, setSanciones] = useState<SancionesResponse | null>(null);
  const [historial, setHistorial] = useState<HistorialReservaItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Carga de saldos, faltas e historial desde Supabase
  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [perfData, sancData, histData] = await Promise.all([
        getUsuarioMe(),
        getUsuarioSanciones(),
        getHistorialReservas(1, 5),
      ]);
      setPerfil(perfData);
      setSanciones(sancData);
      setHistorial(histData.reservas);
    } catch (err: any) {
      // Se informa el problema; no se rellenan saldos ni faltas por defecto
      setErrorMsg(err?.message || 'No pudimos cargar tu saldo, tus faltas y tu historial. Inténtalo de nuevo.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // "Reservar de nuevo" desde una tarjeta del historial: se reaprovecha el bloque, grupo y cubículo reales
  const handleRepeatReservation = (item: HistorialReservaItem) => {
    // El bloque se recalcula para hoy (misma duración) porque la reserva original ya pasó
    const block = bloqueDesdeAhora(duracionBloque(`${item.horaInicio} a ${item.horaFin}`) <= 60 ? 60 : 120);
    onUpdateFlowState({
      selectedCubicle: item.cubiculoNumero,
      selectedCubiculoId: null,
      selectedBlock: block,
      fecha: undefined, // el bloque se recalculó para hoy
      personas: Math.min(4, Math.max(2, item.cantidadPersonas)),
    });
    // Se vuelve al plano para confirmar disponibilidad real del cubículo antes de reservar
    onNavigate('02');
  };

  const estadoUI = (estado: string): ReservationStatus => {
    switch (estado) {
      case 'CONFIRMADA':
        return 'Confirmada';
      case 'EN_USO':
        return 'En uso';
      case 'LIBERADA':
      case 'FINALIZADA_HORA':
        return 'Liberada';
      default: // CANCELADA_USUARIO, ANULADA_INASISTENCIA
        return 'Anulada';
    }
  };
  const estadoTexto = (estado: string) =>
    ({
      CANCELADA_USUARIO: 'Cancelada por ti (cuota devuelta al 100%, sin falta)',
      ANULADA_INASISTENCIA: 'Anulada por no hacer check-in (cuota devuelta, 1 falta)',
      FINALIZADA_HORA: 'Uso completo del bloque',
      LIBERADA: 'Liberada antes de tiempo',
    } as Record<string, string>)[estado] ?? '';

  // Cuotas reales (Supabase); mientras cargan se muestran en 0 sin inventar saldos
  const minLibresHoy = perfil?.cuotas.disponibleHoyMinutos ?? 0;
  const minUsadosHoy = perfil?.cuotas.usadoHoyMinutos ?? 0;
  const minLibresSemana = perfil?.cuotas.disponibleSemanaMinutos ?? 0;
  const minUsadosSemana = perfil?.cuotas.usadoSemanaMinutos ?? 0;
  const maxHoy = minLibresHoy + minUsadosHoy || 1800;
  const maxSemana = minLibresSemana + minUsadosSemana || 1800;
  const faltasCount = sanciones?.faltasAcumuladas ?? 0;
  const ultimaLiberada = historial.find((h) => h.estado === 'LIBERADA' && h.minutosDevueltos > 0);

  const formatoHoras = (min: number) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    if (h > 0 && m > 0) return `${h} h ${m} min`;
    if (h > 0) return `${h} h`;
    return `${m} min`;
  };
  // Mientras se cargan los datos se muestra «…» en lugar de ceros que parecerían un saldo real
  const sinDatos = !perfil;
  const valor = (min: number) => (sinDatos ? '…' : formatoHoras(min));
  const faltasTexto = sanciones ? `${faltasCount} de 3 en el ciclo` : '… de 3 en el ciclo';
  // "2026-11-21" -> "21 nov"
  const fechaCorta = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return iso;
    return new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'UTC' })
      .format(new Date(Date.UTC(y, m - 1, d)))
      .replace('.', '');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader title="Mi uso y cuota" onOpenProfile={onOpenProfile} />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <div className="space-y-2 text-left">
          <StageChip step={6} name="Mi uso y cuota" />
          <h2 className="text-[22px] leading-[28px] font-semibold text-[#0A1E38]">
            Tu uso y cuota
          </h2>
        </div>

        {errorMsg && (
          <StateBanner
            tone="error"
            title="No pudimos cargar tu uso y cuota"
            message={errorMsg}
            actionLabel="Reintentar"
            onAction={fetchData}
          />
        )}

        {/* Group 1: Today's Quota */}
        <Card>
          <div className="space-y-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-1">
                  <span className="text-[14px] leading-[20px] font-normal text-[#475569]">
                    Cuota de hoy (máximo {formatoHoras(maxHoy)})
                  </span>
                  <HelpIconButton label="Cuota de hoy" onClick={() => onOpenHelp('cuota')} />
                </div>
                <p className="text-[18px] leading-[24px] font-semibold text-[#0A1E38] tabular-nums">
                  {valor(minLibresHoy)} disponibles
                </p>
              </div>
              <StateBadge tone="success" label={`${valor(minUsadosHoy)} usados`} />
            </div>

            <div className="space-y-2">
              <div className="w-full h-3 bg-[#E8F2FF] border border-[#1557A0]/40 rounded-full overflow-hidden flex">
                <div
                  className="bg-[#1557A0] h-full transition-all"
                  style={{ width: `${Math.min(100, (minUsadosHoy / maxHoy) * 100)}%` }}
                />
                <div
                  className="bg-white h-full transition-all"
                  style={{ width: `${Math.min(100, (minLibresHoy / maxHoy) * 100)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[12px] leading-[16px] text-[#475569]">
                <span className="flex items-center gap-1">
                  <AppIcon name="schedule" className="text-[#1557A0]" />
                  <span>Usado: {valor(minUsadosHoy)}</span>
                </span>
                <span className="flex items-center gap-1 font-semibold text-[#0C6B40]">
                  <AppIcon name="check_circle" />
                  <span>Libre: {valor(minLibresHoy)}</span>
                </span>
              </div>
            </div>

            {ultimaLiberada && (
              <InfoBanner>
                Recuperaste <strong className="font-semibold">{formatoHoras(ultimaLiberada.minutosDevueltos)}</strong> al liberar el Cubículo {ultimaLiberada.cubiculoNumero}
                {ultimaLiberada.horaLiberacion ? ` a las ${ultimaLiberada.horaLiberacion}` : ''}.
              </InfoBanner>
            )}
          </div>
        </Card>

        {/* Group 2: Weekly Quota + Absences */}
        <Card>
          <div className="space-y-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-2">
                <span className="block text-[14px] leading-[20px] font-normal text-[#475569]">
                  Cuota semanal (máximo {formatoHoras(maxSemana)})
                </span>
                <p className="text-[18px] leading-[24px] font-semibold text-[#0A1E38] tabular-nums">
                  {valor(minLibresSemana)} disponibles
                </p>
              </div>
              <StateBadge tone="info" label={`${valor(minUsadosSemana)} usados`} />
            </div>

            <div className="space-y-2">
              <div className="w-full h-3 bg-[#E8F2FF] rounded-full overflow-hidden flex">
                <div
                  className="bg-[#1557A0] h-full transition-all"
                  style={{ width: `${Math.min(100, (minUsadosSemana / maxSemana) * 100)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[12px] leading-[16px] text-[#475569]">
                <span>Consumido: {valor(minUsadosSemana)}</span>
                <span>Límite semanal: {formatoHoras(maxSemana)}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-[#D3DFEE] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-[14px] leading-[20px] font-normal text-[#475569]">
                  Faltas
                </span>
                <HelpIconButton
                  label="Faltas por no hacer check-in"
                  onClick={() => onOpenHelp('faltas')}
                />
              </div>
              <StateBadge
                tone={faltasCount >= 3 ? 'error' : 'warning'}
                label={faltasTexto}
              />
            </div>
          </div>
        </Card>

        {/* Group 3: History con Datos de Supabase */}
        <div className="space-y-4 text-left">
          <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
            Historial reciente
          </h3>

          {!isLoading && !errorMsg && historial.length === 0 && (
            <Card>
              <p className="text-[14px] leading-[20px] text-[#475569] text-left">
                Aún no tienes reservas en tu historial.
              </p>
            </Card>
          )}

          {/* Historial real (Supabase): consumo y devolución de cuota por reserva */}
          {historial.map((item) => {
            const consumoNeto = Math.max(0, item.minutosReservados - item.minutosDevueltos);
            return (
              <Card key={item.id}>
                <div className="space-y-4 text-left">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-2">
                      <p className="text-[16px] leading-[24px] font-semibold text-[#0A1E38]">
                        {item.cubiculoTexto}
                      </p>
                      <p className="text-[14px] leading-[20px] font-normal text-[#475569]">
                        {fechaCorta(item.fecha)} · De {item.bloqueTexto}
                        {item.horaLiberacion ? ` · Liberada a las ${item.horaLiberacion}` : ''}
                      </p>
                      {estadoTexto(item.estado) && (
                        <p className="text-[12px] leading-[16px] font-normal text-[#475569]">
                          {estadoTexto(item.estado)}
                        </p>
                      )}
                    </div>
                    <ReservationStatusBadge status={estadoUI(item.estado)} />
                  </div>

                  <div className="p-3 rounded-[10px] bg-[#E8F2FF] border border-[#1557A0]/20 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] leading-[20px] font-normal text-[#0A1E38]">
                        Cuota reservada
                      </span>
                      <span className="text-[14px] leading-[20px] font-semibold text-[#0A1E38] tabular-nums">
                        {formatoHoras(item.minutosReservados)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] leading-[20px] font-normal text-[#0A1E38]">
                        Cuota devuelta
                      </span>
                      <span className="text-[14px] leading-[20px] font-semibold text-[#0C6B40] tabular-nums">
                        +{formatoHoras(item.minutosDevueltos)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] leading-[20px] font-normal text-[#0A1E38]">
                        Consumo neto
                      </span>
                      <span className="text-[14px] leading-[20px] font-semibold text-[#1557A0] tabular-nums">
                        {formatoHoras(consumoNeto)}
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <SecondaryButton
                      icon="refresh"
                      onClick={() => handleRepeatReservation(item)}
                      className="flex-1"
                    >
                      Reservar de nuevo
                    </SecondaryButton>
                    {item.estado === 'LIBERADA' && (
                      <SecondaryButton
                        icon="receipt_long"
                        onClick={() => {
                          onUpdateFlowState({ detalleReservaId: item.id });
                          onNavigate('12');
                        }}
                        className="flex-1"
                      >
                        Ver detalle
                      </SecondaryButton>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Group 4: Primary Action */}
        <PrimaryButton icon="search" onClick={() => onNavigate('01')}>
          Buscar otro cubículo
        </PrimaryButton>

        <DemoFooter />
      </div>
    </div>
  );
};
