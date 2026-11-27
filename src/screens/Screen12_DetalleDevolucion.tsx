import React, { useState, useEffect } from 'react';
import { ScreenProps } from '../types';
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
} from '../components/DesignSystem';
import {
  getDetalleDevolucion,
  getHistorialReservas,
  DetalleDevolucionResponse,
} from '../lib/supabase';

export const Screen12_DetalleDevolucion: React.FC<ScreenProps> = ({
  onNavigate,
  onOpenProfile,
  onOpenHelp,
  flowState,
}) => {
  const [detalle, setDetalle] = useState<DetalleDevolucionResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setIsLoading(true);
      try {
        // Reserva elegida en la Pantalla 11; si se llega directo, la última liberada del usuario
        let reservaId = flowState.detalleReservaId ?? null;
        if (!reservaId) {
          const hist = await getHistorialReservas(1, 20);
          reservaId = hist.reservas.find((h) => h.estado === 'LIBERADA')?.id ?? null;
        }
        if (!reservaId) throw new Error('Aún no tienes una reserva liberada con devolución de cuota.');
        const data = await getDetalleDevolucion(reservaId);
        if (mounted) setDetalle(data);
      } catch (err: any) {
        if (mounted) setErrorMsg(err?.message || 'No pudimos cargar el detalle de tu devolución. Inténtalo de nuevo.');
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doorCode = detalle?.cubiculoPuerta || '—';
  const fmtMin = (min: number) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h > 0 ? (m > 0 ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  };
  const totalMin = detalle ? detalle.minutosUsados + detalle.minutosDevueltos : 0;
  const usadoPct = totalMin > 0 ? (detalle!.minutosUsados / totalMin) * 100 : 0;

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Detalle de devolución"
        onBack={() => onNavigate('11')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={6} name="Mi uso y cuota" />

        {errorMsg && (
          <StateBanner tone="error" title="No pudimos mostrar el detalle" message={errorMsg} />
        )}

        {/* Group 1: Cubicle Identity */}
        <Card>
          <div className="flex items-start justify-between gap-2 text-left">
            <div className="space-y-2">
              <h2 className="text-[22px] leading-[28px] font-semibold text-[#0A1E38]">
                Cubículo {detalle?.cubiculoNumero || flowState.selectedCubicle}
              </h2>
              <p className="flex items-center text-[14px] leading-[20px] font-normal text-[#475569]">
                Puerta {doorCode}
                <HelpIconButton label="Código de la puerta" onClick={() => onOpenHelp('codigo_puerta')} />
              </p>
            </div>
            <ReservationStatusBadge status="Liberada" />
          </div>
        </Card>

        {/* Group 2: Chronological Summary con Datos de Supabase */}
        <Card>
          <div className="space-y-4 text-left">
            <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
              Resumen de cuota y uso
            </h3>

            {isLoading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-4 bg-slate-200 rounded w-3/4" />
                <div className="h-4 bg-slate-200 rounded w-1/2" />
                <div className="h-4 bg-slate-200 rounded w-2/3" />
              </div>
            ) : (
              <div className="space-y-1">
                <FieldRow
                  icon="schedule"
                  label="Bloque horario"
                  value={detalle ? `De ${detalle.bloquePactado}` : '—'}
                />
                <FieldRow
                  icon="qr_code_scanner"
                  label="Check-in"
                  value={detalle?.horaCheckIn ?? '—'}
                />
                <FieldRow
                  icon="door_front"
                  label="Hora de liberación"
                  value={detalle?.horaLiberacion ?? '—'}
                />
                <FieldRow
                  icon="schedule"
                  label="Tiempo usado"
                  value={detalle?.tiempoUsado ?? '—'}
                />
                {detalle?.revisionMantenimiento && (
                  <FieldRow
                    icon="warning"
                    label="Revisión de mantenimiento"
                    value={`${detalle.revisionMantenimiento.horario}${detalle.revisionMantenimiento.sinCargo ? ' (sin cargo)' : ''}`}
                  />
                )}
              </div>
            )}

            <div className="pt-2 flex items-center justify-between">
              <span className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
                Cuota devuelta
              </span>
              <StateBadge
                tone="success"
                label={detalle?.cuotaDevuelta ?? '—'}
              />
            </div>

            <div className="space-y-2 pt-2">
              <div className="flex justify-between text-[12px] leading-[16px] text-[#475569]">
                <span className="flex items-center gap-1">
                  <AppIcon name="schedule" className="text-[#1557A0]" />
                  <span>Usado: {detalle?.tiempoUsado ?? '—'}</span>
                </span>
                <span className="flex items-center gap-1 font-semibold text-[#0C6B40]">
                  <AppIcon name="check_circle" />
                  <span>Cuota libre: {detalle ? fmtMin(detalle.minutosDevueltos) : '—'}</span>
                </span>
              </div>
              <div className="w-full h-3 bg-[#E8F2FF] border border-[#1557A0]/40 rounded-full overflow-hidden flex">
                <div className="h-full bg-[#1557A0]" style={{ width: `${usadoPct}%` }} />
                <div className="h-full bg-white" style={{ width: `${100 - usadoPct}%` }} />
              </div>
            </div>
          </div>
        </Card>

        <InfoBanner title="Devolución automática de cuota">
          Al liberar antes de las {detalle?.horaFin ?? 'hora de fin'}, el tiempo restante regresa a tu cuota al instante.
        </InfoBanner>

        <div className="space-y-3">
          <PrimaryButton icon="schedule" onClick={() => onNavigate('11')}>
            Volver a Mi uso
          </PrimaryButton>
          <SecondaryButton icon="search" onClick={() => onNavigate('01')}>
            Buscar otro cubículo
          </SecondaryButton>
        </div>

        <DemoFooter />
      </div>
    </div>
  );
};
