import React, { useState } from 'react';
import { HelpTopicId } from '../types';
import { AppIcon, PrimaryButton } from './DesignSystem';

const HELP_TOPICS: Record<
  HelpTopicId,
  {
    title: string;
    body: string;
  }
> = {
  tolerancia: {
    title: 'Tolerancia de check-in',
    body: 'Tienes 10 minutos desde la hora de inicio de tu bloque (por ejemplo, si empieza a las 15:00, hasta las 15:10) para escanear el QR de la puerta o escribir su código. Si no haces check-in a tiempo, liberamos el cubículo, no se descuenta tu cuota y sumas 1 falta.',
  },
  cuota: {
    title: 'Cuota de hoy',
    body: 'Tienes hasta 30 horas a la semana (y hasta 30 horas al día dentro de ese total) para reservar cubículos. Si cancelas antes de hacer check-in, recuperas el 100 % sin falta. Si liberas el cubículo antes de que termine tu bloque, recuperas al instante los minutos que no usaste.',
  },
  codigo_grupo: {
    title: 'Código del grupo',
    body: 'Es la clave de 4 dígitos (por ejemplo, 4827) que ve la responsable en «Mi reserva» y al hacer check-in. Compártela con tus compañeros: la ingresan en «Unirme con código del grupo» para confirmar su llegada sin gastar su cuota.',
  },
  codigo_puerta: {
    title: 'Código de la puerta',
    body: 'Es el código impreso en la placa junto al QR de la puerta. Se lee así: EDIFICIO + PISO - C + NÚMERO DE CUBÍCULO. Por ejemplo, BC3-C01 = Biblioteca Central (BC) · Piso 3 · Cubículo 01, y CIA2-C04 = CIA · Piso 2 · Cubículo 04. Puedes escribirlo para hacer check-in si el QR no se lee.',
  },
  faltas: {
    title: 'Faltas por no hacer check-in',
    body: 'Sumas 1 falta cuando confirmas una reserva y no haces check-in dentro de los 10 minutos de tolerancia. Al acumular 3 faltas en el ciclo, se bloquean tus reservas por 7 días.',
  },
};

export const HelpBottomSheet: React.FC<{
  topic: HelpTopicId | null;
  onClose: () => void;
}> = ({ topic, onClose }) => {
  if (!topic) return null;
  const content = HELP_TOPICS[topic];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={content.title}
      className="absolute inset-0 z-[60] flex flex-col justify-end bg-[#0A1E38]/50 backdrop-blur-xs animate-fadeIn"
    >
      <div className="flex-1" onClick={onClose} />
      <div className="bg-white rounded-t-[12px] p-[20px] shadow-[0_-4px_20px_rgba(10,30,56,0.12)] border-t border-[#D3DFEE] animate-slideUp space-y-5 text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AppIcon name="info" className="text-[#1557A0]" />
            <h2 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
              {content.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ayuda"
            className="min-w-[48px] min-h-[48px] -mr-2 -mt-2 rounded-[10px] flex items-center justify-center text-[#475569] hover:bg-[#F3F6FA] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
          >
            <AppIcon name="close" />
          </button>
        </div>

        <p className="text-[14px] leading-[22px] font-normal text-[#0A1E38]">{content.body}</p>

        <PrimaryButton icon="check_circle" onClick={onClose}>
          Entendido
        </PrimaryButton>
      </div>
    </div>
  );
};

interface FaqItem {
  id: string;
  question: string;
  steps: string[];
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'reservar',
    question: '¿Cómo reservar un cubículo?',
    steps: [
      'Elige el bloque horario y la cantidad de integrantes (2 a 4 personas).',
      'Toca «Elegir cubículo en CIA» y selecciona un cubículo libre en el plano.',
      'Revisa las horas de tu cuota y toca «Confirmar reserva».',
    ],
  },
  {
    id: 'checkin',
    question: '¿Cómo hacer check-in al llegar?',
    steps: [
      'Abre «Mis reservas» o la pestaña «Escanear» dentro de los 10 minutos desde la hora de inicio de tu bloque.',
      'Apunta la cámara al QR de la puerta o escribe el código impreso junto a él (por ejemplo, CIA2-C04).',
      'Comparte con tu equipo el código del grupo de 4 dígitos que aparece en pantalla.',
    ],
  },
  {
    id: 'tarde',
    question: '¿Qué pasa si llego tarde?',
    steps: [
      'Tienes 10 minutos de tolerancia desde el inicio de tu bloque horario.',
      'Si no haces check-in dentro de esos 10 minutos, la reserva se anula y el cubículo queda libre.',
      'No pierdes tu cuota de hoy, pero sumas 1 falta (3 faltas en el ciclo bloquean 7 días).',
    ],
  },
  {
    id: 'liberar',
    question: '¿Cómo liberar y recuperar horas?',
    steps: [
      'La responsable entra a «Mis reservas» (cubículo en uso) y toca «Liberar cubículo ahora».',
      'Confirma la liberación para dejar el cubículo disponible al instante.',
      'Las horas que no usaste regresan automáticamente a tu cuota diaria y semanal.',
    ],
  },
  {
    id: 'unirse',
    question: '¿Cómo se une mi grupo?',
    steps: [
      'Quien reservó ve el código de 4 dígitos en «Mi reserva» y lo comparte con el grupo.',
      'Cada integrante entra a «Escanear → Unirme con código del grupo» o desde su perfil.',
      'Ingresa los 4 dígitos y confirma su llegada sin gastar su propia cuota.',
    ],
  },
];

export const FaqBottomSheet: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  const [openId, setOpenId] = useState<string | null>('reservar');

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ayuda y preguntas frecuentes"
      className="absolute inset-0 z-[60] flex flex-col justify-end bg-[#0A1E38]/50 backdrop-blur-xs animate-fadeIn"
    >
      <div className="flex-1" onClick={onClose} />
      <div className="bg-white rounded-t-[12px] p-[20px] shadow-[0_-4px_20px_rgba(10,30,56,0.12)] border-t border-[#D3DFEE] animate-slideUp space-y-5 text-left max-h-[82vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1">
            <h2 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
              Ayuda y preguntas frecuentes
            </h2>
            <p className="text-[14px] leading-[20px] font-normal text-[#475569]">
              Toca una pregunta para ver los pasos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ayuda y preguntas frecuentes"
            className="min-w-[48px] min-h-[48px] -mr-2 -mt-2 rounded-[10px] flex items-center justify-center text-[#475569] hover:bg-[#F3F6FA] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
          >
            <AppIcon name="close" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 no-scrollbar">
          {FAQ_ITEMS.map((item) => {
            const isExpanded = openId === item.id;
            return (
              <div
                key={item.id}
                className={`rounded-[12px] border transition ${
                  isExpanded
                    ? 'bg-[#E8F2FF] border-[#1557A0]'
                    : 'bg-[#F3F6FA] border-[#D3DFEE]'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setOpenId(isExpanded ? null : item.id)}
                  className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
                >
                  <span className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
                    {item.question}
                  </span>
                  <AppIcon
                    name={isExpanded ? 'expand_less' : 'expand_more'}
                    className="text-[#1557A0]"
                  />
                </button>

                {isExpanded && (
                  <ol className="px-4 pb-4 pt-1 space-y-2 text-[14px] leading-[20px] font-normal text-[#0A1E38] list-decimal list-inside animate-fadeIn">
                    {item.steps.map((step, index) => (
                      <li key={index}>{step}</li>
                    ))}
                  </ol>
                )}
              </div>
            );
          })}
        </div>

        <div className="shrink-0 pt-1">
          <PrimaryButton icon="check_circle" onClick={onClose}>
            Entendido
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
};
