import React, { useState, useEffect } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  ActiveReservationCard,
  AppIcon,
  Card,
  InfoBanner,
  PrimaryButton,
  ResultSummaryCard,
  SecondaryButton,
  StateBanner,
} from '../components/DesignSystem';
import { getEstadoGrupo, horaLima } from '../lib/supabase';

export const Screen14_TeUnisteAlGrupo: React.FC<ScreenProps> = ({
  onNavigate,
  onOpenProfile,
  onOpenHelp,
  flowState,
}) => {
  const [showNormas, setShowNormas] = useState(false);
  const [estadoGrupo, setEstadoGrupo] = useState<{ integrantesRegistrados: number; totalProgramados: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Datos del grupo al que se unió el usuario (guardados al validar el código en la Pantalla 13).
  // No se usa «mi reserva activa»: si la persona también tiene una reserva propia, sería otra distinta.
  const grupo = flowState.grupoUnido ?? null;

  const loadData = async () => {
    if (!grupo) return;
    try {
      setError(null);
      setEstadoGrupo(await getEstadoGrupo(grupo.reservaId));
    } catch (err: any) {
      setError(err?.message || 'No pudimos actualizar cuántos integrantes ya llegaron.');
    }
  };

  useEffect(() => {
    loadData();
    // Solo al entrar a la pantalla
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sin grupo guardado (se entró a la pantalla sin pasar por el código): salida clara hacia el paso correcto
  if (!grupo) {
    return (
      <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
        <AppHeader title="Te uniste al grupo" onBack={() => onNavigate('13')} onOpenProfile={onOpenProfile} />
        <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
          <StageChip step={4} name="Check-in" />
          <StateBanner tone="warning" title="Aún no te has unido a un grupo">
            <div className="space-y-2">
              <p>Ingresa el código de 4 dígitos que te dio la responsable para confirmar tu llegada.</p>
              <PrimaryButton icon="group_add" onClick={() => onNavigate('13')}>
                Ingresar código del grupo
              </PrimaryButton>
            </div>
          </StateBanner>
          <DemoFooter />
        </div>
      </div>
    );
  }

  const bloque = `${horaLima(grupo.horaInicio)} a ${horaLima(grupo.horaFin)}`;
  const endTime = horaLima(grupo.horaFin);
  const miCheckIn = horaLima(grupo.horaUnion);
  const presentes = estadoGrupo?.integrantesRegistrados ?? grupo.integrantesActuales;
  const totalPersonas = estadoGrupo?.totalProgramados ?? grupo.aforoMaximo;

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Te uniste al grupo"
        onBack={() => onNavigate('13')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={4} name="Check-in" />

        {error && (
          <StateBanner tone="error" title="No pudimos actualizar tu grupo">
            <div className="space-y-2">
              <p>{error}</p>
              <SecondaryButton icon="refresh" onClick={loadData}>
                Reintentar
              </SecondaryButton>
            </div>
          </StateBanner>
        )}

        {/* Compact Active Reservation Card: el grupo real al que te uniste */}
        <ActiveReservationCard cubicle={grupo.cubiculoNumero} block={bloque} status="En uso" />

        <ResultSummaryCard
          tone="success"
          icon="check_circle"
          title="Ya te uniste al grupo"
          description={`Confirmamos tu llegada al cubículo a las ${miCheckIn}.`}
          rows={[
            {
              icon: 'dialpad',
              label: 'Código del grupo',
              value: grupo.codigo,
              onHelpClick: () => onOpenHelp('codigo_grupo'),
              helpLabel: 'Código del grupo',
            },
            {
              icon: 'door_front',
              label: 'Puerta',
              value: grupo.puerta,
              onHelpClick: () => onOpenHelp('codigo_puerta'),
              helpLabel: 'Código de la puerta',
            },
            {
              icon: 'qr_code_scanner',
              label: 'Tu llegada',
              value: miCheckIn,
            },
            {
              icon: 'groups',
              label: 'Integrantes',
              value: `${presentes} de ${totalPersonas} en el cubículo`,
            },
          ]}
        />

        <InfoBanner title="Cuota protegida">
          Esta reserva pertenece a la responsable del grupo. No se descuenta tu cuota personal.
        </InfoBanner>

        {/* Collapsible Norms placed BEFORE thumb CTA */}
        <Card>
          <button
            type="button"
            onClick={() => setShowNormas(!showNormas)}
            aria-expanded={showNormas}
            className="w-full min-h-[48px] flex items-center justify-between gap-3 text-left cursor-pointer rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <AppIcon name="info" className="text-[#1557A0]" />
              <div className="min-w-0 space-y-1">
                <span className="block text-[16px] leading-[22px] font-semibold text-[#0A1E38]">
                  Normas del cubículo CIA
                </span>
                <span className="block text-[14px] leading-[20px] font-normal text-[#475569]">
                  Volumen moderado y horario de salida
                </span>
              </div>
            </div>
            <AppIcon
              name={showNormas ? 'expand_less' : 'expand_more'}
              className="text-[#475569]"
            />
          </button>

          {showNormas && (
            <div className="pt-3 mt-3 border-t border-[#D3DFEE] space-y-2 text-[14px] leading-[20px] font-normal text-[#0A1E38] text-left animate-fadeIn">
              <p>1. Mantén un volumen de voz adecuado para estudiar en grupo.</p>
              <p>2. Al terminar a las {endTime}, deja el cubículo ordenado.</p>
            </div>
          )}
        </Card>

        {/* Single Primary CTA in bottom thumb zone */}
        <PrimaryButton icon="door_front" onClick={() => onNavigate('08')}>
          Ir a mi cubículo
        </PrimaryButton>

        <DemoFooter />
      </div>
    </div>
  );
};
