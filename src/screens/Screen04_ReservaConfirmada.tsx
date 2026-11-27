import React, { useEffect, useState } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  PrimaryButton,
  ResultSummaryCard,
  SecondaryButton,
  StateBanner,
  TextButton,
} from '../components/DesignSystem';
import { duracionBloque, fechaHoyLima, getReservaActiva, getUsuarioMe, ReservaDetalle, UsuarioPerfil } from '../lib/supabase';

export const Screen04_ReservaConfirmada: React.FC<ScreenProps> = ({
  onNavigate,
  onOpenProfile,
  onOpenHelp,
  flowState,
}) => {
  const [reserva, setReserva] = useState<ReservaDetalle | null>(null);
  const [usuario, setUsuario] = useState<UsuarioPerfil | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [reservaData, userData] = await Promise.all([
        getReservaActiva({ preferirEstado: 'CONFIRMADA' }),
        getUsuarioMe(),
      ]);
      // Si no hay reserva activa se deja null (antes se guardaba la respuesta vacía y fallaba .slice de hora_inicio)
      setReserva(reservaData.reserva ?? null);
      setUsuario(userData);
    } catch (err: any) {
      setError(err.message || 'No pudimos cargar el detalle de tu reserva.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const isOneHour = duracionBloque(flowState.selectedBlock) <= 60;
  const sinReserva = !isLoading && !error && !reserva;
  const cubiculoNum = reserva?.numeroCubiculo || flowState.selectedCubicle;
  const cubiculoCodigo = reserva?.cubiculo_codigo || '—';
  const blockText =
    reserva?.hora_inicio && reserva?.hora_fin
      ? `${reserva.hora_inicio.slice(0, 5)} a ${reserva.hora_fin.slice(0, 5)}`
      : flowState.selectedBlock;
  const fmtHoras = (min: number) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h > 0 ? (m > 0 ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  };
  // Cuota realmente usada hoy según Supabase (no se redondea: 90 min ≠ 2 h)
  const horasUsadas = usuario ? `${fmtHoras(usuario.horas_usadas_hoy_minutos)} de ${fmtHoras(usuario.cuotas.maxHoyMinutos)}` : '…';
  const [ini, fin] = blockText.split(' a ');
  const limiteCheckIn = (() => {
    if (!ini || !/^\d{2}:\d{2}$/.test(ini)) return '';
    const [h, m] = ini.split(':').map(Number);
    const total = h * 60 + m + 10;
    return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  })();
  const minutosReserva = reserva
    ? Math.round((new Date(reserva.horaFin).getTime() - new Date(reserva.horaInicio).getTime()) / 60000)
    : NaN;
  const durationLabel = Number.isFinite(minutosReserva) ? fmtHoras(minutosReserva) : isOneHour ? '1 h' : '2 h';
  void fin;

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Reserva confirmada"
        onBack={() => onNavigate('05')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={3} name="Integrantes y reserva" />

        {error && (
          <StateBanner tone="error" title="No pudimos cargar tu reserva">
            <div className="space-y-2">
              <p>{error}</p>
              <SecondaryButton icon="refresh" onClick={loadData}>
                Reintentar
              </SecondaryButton>
            </div>
          </StateBanner>
        )}

        {sinReserva && (
          <StateBanner tone="warning" title="Aún no tienes una reserva confirmada">
            <div className="space-y-2">
              <p>No encontramos una reserva activa en tu cuenta. Elige un cubículo y confirma tu reserva para verla aquí.</p>
              <PrimaryButton icon="search" onClick={() => onNavigate('01')}>
                Buscar un cubículo
              </PrimaryButton>
            </div>
          </StateBanner>
        )}

        {isLoading ? (
          <div className="p-8 text-center bg-white rounded-[16px] border border-[#D3DFEE] space-y-3 animate-pulse">
            <div className="w-12 h-12 rounded-full bg-[#E8F2FF] mx-auto flex items-center justify-center">
              <span className="material-symbols-outlined text-[#1557A0] animate-spin">sync</span>
            </div>
            <p className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
              Cargando tu confirmación...
            </p>
          </div>
        ) : sinReserva ? null : (
          <ResultSummaryCard
            tone="success"
            icon="check_circle"
            statusBadge={reserva?.estado === 'EN_USO' ? 'En uso' : 'Confirmada'}
            title="Tu reserva está confirmada"
            description={`Guardamos el cubículo para tu grupo. Tu puerta es ${cubiculoCodigo}.`}
            rows={[
              {
                icon: 'door_front',
                label: 'Cubículo',
                value: `Cubículo ${cubiculoNum} · CIA Piso 2`,
              },
              {
                icon: 'door_front',
                label: 'Puerta',
                value: cubiculoCodigo,
                onHelpClick: () => onOpenHelp('codigo_puerta'),
                helpLabel: 'Código de la puerta',
              },
              {
                icon: 'schedule',
                label: 'Bloque horario',
                value: `${flowState.fecha && flowState.fecha > fechaHoyLima() ? 'Mañana' : 'Hoy'} de ${blockText} (${durationLabel})`,
              },
              {
                icon: 'groups',
                label: 'Integrantes',
                value: `${reserva?.integrantes_total || flowState.personas} personas`,
              },
              {
                icon: 'schedule',
                label: 'Cuota de hoy usada',
                value: horasUsadas,
                onHelpClick: () => onOpenHelp('cuota'),
                helpLabel: 'Cuota de hoy',
              },
            ]}
          />
        )}

        {!sinReserva && !isLoading && ini && limiteCheckIn && (
          <StateBanner tone="warning" title={`Haz check-in entre las ${ini} y las ${limiteCheckIn}`}>
            Escanea el QR de la puerta al llegar para evitar que tu reserva se anule.
          </StateBanner>
        )}

        {/* Actions */}
        {!sinReserva && (
          <div className="space-y-3">
            <PrimaryButton icon="calendar_today" onClick={() => onNavigate('05')}>
              Ver en Mis reservas
            </PrimaryButton>
            <TextButton icon="door_front" onClick={() => onNavigate('01')}>
              Volver a buscar cubículo
            </TextButton>
          </div>
        )}

        <DemoFooter />
      </div>
    </div>
  );
};
