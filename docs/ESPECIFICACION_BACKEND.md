# ESPECIFICACIÓN DEL SISTEMA BACKEND — CUPO PUCP
## Sistema de Reserva y Devolución de Cubículos de Estudio

---

## 1. RESUMEN EJECUTIVO Y ARQUITECTURA GENERAL

El sistema **CUPO PUCP** es una solución móvil/web orientada a los estudiantes de la Pontificia Universidad Católica del Perú (PUCP) para gestionar de forma eficiente, equitativa y autónoma el uso de los cubículos de estudio grupal (iniciando en el Edificio CIA, Piso 2 y expandible a otros campus y pisos como Ciencias Sociales).

El sistema resuelve las problemáticas críticas de saturación, reservas fantasma y acaparamiento mediante cuatro pilares funcionales:
1. **Control de Cuota Estricto y Dinámico:** Asignación de una cuota de uso (2 horas máximas al día y 6 horas máximas por semana).
2. **Ventana de Check-in y Tolerancia:** Ventana estricta de 10 minutos (por ejemplo, de 15:00 a 15:10) para confirmar la llegada física mediante escaneo de código QR o digitación del código de puerta. Si no se hace check-in, la reserva se anula automáticamente sin descontar cuota, pero sumando una falta por inasistencia.
3. **Liberación Anticipada con Reintegro Inmediato:** Incentivo que permite a la persona responsable liberar el cubículo antes del fin del bloque, restituyendo de inmediato los minutos u horas no utilizadas a su saldo diario y semanal, y dejando el cubículo libre para otros estudiantes.
4. **Grupos Colaborativos con Código Compartido:** El titular (responsable) que compromete su cuota genera un código de grupo numérico de 4 dígitos (ej. `4827`) con el cual los acompañantes (2 a 4 personas en total) registran su asistencia sin gastar su propia cuota personal.

---

## 2. ANÁLISIS DETALLADO PANTALLA POR PANTALLA (19 PANTALLAS + COMPONENTES)

---

### Pantalla 01: Búsqueda de Zonas (`Screen01_BusquedaZonas`)
- **Propósito:** Inicio del flujo de búsqueda; permite al estudiante repetir su última reserva o buscar cubículos disponibles filtrando por tipo, día, bloque horario y cantidad de integrantes.

#### 1. Entidades de datos que se muestran o manipulan
- **Edificio / Zona:** Identificador, nombre (`CIA`, `Ciencias Sociales`), piso (`Piso 2`, `Piso 1`).
- **Cubiculo:** Cantidad de cubículos libres (`2 libres`), capacidad máxima (`4 personas`), equipamiento (`Pizarra acrílica y 2 enchufes`).
- **HorarioBloque:** Opciones de bloques horarios disponibles (`15:00 a 17:00`, `15:00 a 16:00`).
- **Reserva (Historial / Última reserva):** Datos de la última reserva del usuario (`Cubículo 4 · CIA Piso 2 · 15:00 a 17:00 · 3 personas`).
- **ParametrosBusqueda (Estado de sesión / filtro):** Tipo (`Cubículo`), día (`Hoy`), bloque seleccionado, número de personas (`2, 3, 4`).

#### 2. Acciones del usuario
- **Leer:**
  - Consultar la última reserva realizada para reordenar rápido (Atajo Heurística 7.1).
  - Consultar los filtros activos (tipo, día, bloque horario, número de personas).
  - Consultar la disponibilidad de zonas según los filtros (CIA con 2 libres; Ciencias Sociales sin cupo y horario de próximo bloque disponible a las 17:30).
  - Leer banner informativo sobre la regla de tolerancia de check-in (10 minutos: 15:00 a 15:10).
- **Actualizar / Seleccionar:**
  - Cambiar el bloque horario seleccionado (`15:00 a 17:00` o `15:00 a 16:00`).
  - Cambiar la cantidad de integrantes deseada (`2`, `3` o `4` personas).
  - Ejecutar acción rápida de "Reservar de nuevo" (clona los parámetros de la última reserva y navega a la pantalla 03).
  - Ejecutar "Elegir cubículo en CIA" (navega a la pantalla 02 con los filtros aplicados).

#### 3. Relaciones entre entidades
- Un **Edificio** tiene 1 o más **Pisos**, y cada **Piso** contiene múltiples **Cubículos**.
- Un **Usuario** tiene un historial de **Reservas**, de donde se extrae la última reserva registrada.
- La disponibilidad de un **Cubiculo** se calcula en función de un **HorarioBloque** y una fecha específica.

#### 4. Reglas de negocio visibles en la UI
- Los cubículos tienen una capacidad estándar de hasta 4 personas; la búsqueda exige un mínimo de 2 y máximo de 4 integrantes.
- Si una zona no tiene disponibilidad en el bloque seleccionado, se deshabilita la selección de esa tarjeta y se debe informar al usuario cuándo es el próximo bloque libre (ej. `17:30 a 19:30`).
- Se aplica la regla de tolerancia: 10 minutos al inicio del bloque para hacer check-in con QR.

#### 5. Estados de la aplicación
- **Loading:** Carga inicial de disponibilidad de zonas y de la última reserva del estudiante.
- **Con datos:** Zonas con cupo disponibles y zonas agotadas debidamente señalizadas con badges semánticos (`2 libres`, `Sin cupo`).
- **Vacío:** No hay cubículos disponibles en ninguna zona del campus para el horario seleccionado (muestra sugerencias de próximos bloques).
- **Error:** Falla en la conectividad con el servicio de disponibilidad o sesión expirada.

---

### Pantalla 02: Búsqueda de Ambiente en Plano (`Screen02_BusquedaAmbiente`)
- **Propósito:** Representación visual del plano arquitectónico del piso (CIA Piso 2) mostrando el estado en tiempo real de cada cubículo para permitir la selección de uno libre.

#### 1. Entidades de datos que se muestran o manipulan
- **Piso / Nivel:** Edificio CIA, Piso 2.
- **Cubiculo (Catálogo C1 a C8):**
  - Identificador (`C1` a `C8`), número (`1` a `8`).
  - Código de puerta físico (`CIA2-C01` a `CIA2-C08`).
  - Capacidad (`4 personas`).
  - Equipamiento (`Pizarra acrílica y 2 enchufes`, `Luz natural`).
  - Estado en el bloque horario (`libre`, `reservado`, `ocupado`, `en revisión de mantenimiento`).
  - Detalle contextual (`En uso hasta las 16:30`, `En revisión de 15:52 a 15:55`, `Ya tiene reserva de 15:00 a 17:00`).
- **SeleccionActual:** Cubículo elegido por el usuario (por defecto `C4` o `C6`).

#### 2. Acciones del usuario
- **Leer:**
  - Ver el plano con la cuadrícula de cubículos y su estado codificado (Verde = Libre, Azul = Elegido por ti, Gris/Candado = Ocupado, Ámbar = Reservado/Revisión).
  - Ver la tarjeta de detalle del cubículo seleccionado (número, puerta, capacidad, equipamiento y tolerancia).
- **Actualizar / Seleccionar:**
  - Seleccionar un cubículo alternativo libre (`C4` o `C6`).
  - Intentar tocar un cubículo no disponible (interacción bloqueada/deshabilitada).
  - Presionar el botón de confirmación de selección `Reservar Cubículo X` (avanza a la pantalla 03).
  - Presionar botón volver a la pantalla 01.

#### 3. Relaciones entre entidades
- El **Piso** agrupa a un conjunto de **Cubículos**.
- Cada **Cubiculo** tiene un estado transaccional dependiente de la existencia de **Reservas** activas o eventos de **Mantenimiento**.

#### 4. Reglas de negocio visibles en la UI
- Solo se puede interactuar con cubículos cuyo estado sea `libre`. Los estados `ocupado`, `reservado` y `en revisión` deben tener el botón deshabilitado (`aria-disabled="true"`, `cursor-not-allowed`).
- Solo se puede tener un cubículo seleccionado a la vez por usuario.
- El cubículo seleccionado actualiza el contexto del flujo antes de avanzar.

#### 5. Estados de la aplicación
- **Loading:** Renderizado y sincronización del estado en tiempo real del plano.
- **Con datos:** Cubículos libres (`C4` y `C6`) y no disponibles (`C1`, `C2`, `C3`, `C5`, `C7`, `C8`) claramente diferenciados.
- **Error:** Conflicto de concurrencia si el cubículo seleccionado cambia a ocupado mientras el usuario lo visualiza.
- **Vacío:** Si entre el paso 01 y 02 se agotaron todos los cubículos del piso (muestra alerta y retorno a la pantalla 01).

---

### Pantalla 03: Integrantes y Reserva (`Screen03_IntegrantesReserva`)
- **Propósito:** Pantalla de revisión previa y confirmación. Muestra el resumen del cubículo, la cuota diaria a descontar, los integrantes requeridos y la regla de check-in.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva (Borrador / Pre-reserva):** Cubículo, día (`Hoy`), bloque horario (`15:00 a 17:00` o `15:00 a 16:00`), cantidad de personas (`2`, `3` o `4`).
- **Usuario (Titular / Responsable):** Usuario en sesión (`mrosass@pucp.edu.pe`), rol `Responsable`.
- **CuotaUsuario:**
  - Horas máximas diarias (`2 h`) y semanales (`6 h`).
  - Saldo libre antes de reservar (`2 h de 2 h libres`).
  - Horas a descontar (`1 h` o `2 h` según bloque).
  - Saldo resultante tras la reserva (`0 h` o `1 h`).
- **IntegrantesGrupo:**
  - 1 titular confirmado (aporta la cuota).
  - N-1 integrantes pendientes (se unirán mediante el código de grupo tras el check-in).

#### 2. Acciones del usuario
- **Leer:**
  - Resumen completo de la reserva y código de puerta asignada.
  - Lista de integrantes con sus roles y estados (Responsable vs Pendientes).
  - Gráfico de barra de consumo de cuota y desglose de horas a descontar.
  - Regla de check-in con botón desplegable "Ver detalle de la regla".
- **Crear (Confirmar reserva):**
  - Presionar el botón `Confirmar reserva` (desencadena la creación formal de la reserva en el backend, la deducción de la cuota y la generación del código de grupo).
- **Leer / Ayuda:**
  - Tocar botón de ayuda contextual sobre la cuota o sobre la tolerancia de check-in.

#### 3. Relaciones entre entidades
- Una **Reserva** vincula a un **Usuario** (titular/responsable), un **Cubiculo** y un **HorarioBloque**.
- La confirmación genera un débito en el saldo de **CuotaUsuario**.
- Se inicializan los registros de **ReservaIntegrante** para los acompañantes requeridos.

#### 4. Reglas de negocio visibles en la UI
- Para confirmar la reserva, el grupo debe tener como mínimo 2 personas.
- El titular es quien aporta la cuota íntegra del bloque horario (1 h o 2 h).
- Si el titular no tiene saldo suficiente de cuota diaria o semanal, el sistema no debe permitir la confirmación (debe bifurcar a la pantalla 15).
- Se impone la regla de tolerancia: check-in obligatorio entre las 15:00 y las 15:10; si no se cumple, la reserva se anula y suma 1 falta al ciclo académico.
- El botón de confirmación entra en estado de carga mientras procesa la transacción para evitar doble envío (*idempotencia*).

#### 5. Estados de la aplicación
- **Loading:** Estado `isConfirming` en el botón principal mientras se valida la cuota y se bloquea el cubículo en el backend.
- **Con datos:** Formulario completo con todos los campos validados y listos para confirmar.
- **Error:** Fallo por cuota insuficiente (lleva a pantalla 15) o cubículo tomado por otro usuario (lleva a pantalla 16).

---

### Pantalla 04: Reserva Confirmada (`Screen04_ReservaConfirmada`)
- **Propósito:** Comprobante de éxito tras la creación de la reserva; instruye al estudiante sobre la puerta asignada y la ventana de check-in obligatoria.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Identificador único, estado `Confirmada`.
- **Cubiculo:** Número (`4` o `6`), código de puerta (`CIA2-C04`), edificio y piso.
- **HorarioBloque:** Horas de inicio y fin (`15:00 a 17:00` o `15:00 a 16:00`), duración (`1 h` o `2 h`).
- **CuotaUsuario:** Cuota consumida (`2 h de 2 h` o `1 h de 2 h`).
- **Integrantes:** Número de personas autorizadas (`3 personas`).

#### 2. Acciones del usuario
- **Leer:**
  - Comprobante verde con checkmark de éxito y detalles de la reserva.
  - Alerta de advertencia recordando la ventana de check-in de 15:00 a 15:10.
- **Navegar:**
  - Presionar `Ver en Mis reservas` (navega a pantalla 05).
  - Presionar `Volver a buscar cubículo` (retorna a pantalla 01).

#### 3. Relaciones entre entidades
- Entidad **Reserva** en estado persistido `Confirmada`, vinculada a **Cubiculo**, **Usuario** y **TransaccionCuota**.

#### 4. Reglas de negocio visibles en la UI
- La confirmación bloquea formalmente el cubículo ante terceros.
- Se emite un aviso restrictivo de que el QR debe ser escaneado a la llegada para evitar la anulación automática.

#### 5. Estados de la aplicación
- **Con datos:** Presentación estática del comprobante de éxito.
- **Error:** Si se accede sin una reserva activa, redirige a la pantalla 01.

---

### Pantalla 05: Mi Reserva Activa y Cuenta Regresiva (`Screen05_MiReserva`)
- **Propósito:** Gestión integral de la reserva confirmada en espera de check-in; cuenta regresiva en vivo de los 10 minutos de tolerancia, acceso al código de grupo, visualización del plano y cancelación voluntaria.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Estado `Confirmada`, bloque horario, código de puerta (`CIA2-C04`).
- **TemporizadorCheckIn:** Segundos restantes de tolerancia (ej. 6:00 minutos restantes, son las 15:04 y vence a las 15:10).
- **CodigoGrupo:** Código secreto de 4 dígitos (`4827`) para los integrantes.
- **Integrantes:** Estado de presencia (`1 de 3 en el cubículo`).
- **PlanoUbicacion:** Referencias espaciales ("Al subir por las escaleras, gira a la derecha").

#### 2. Acciones del usuario
- **Leer:**
  - Tarjeta de reserva activa con badge `Confirmada`.
  - Reloj display grande con cuenta regresiva en vivo de la tolerancia (cambia a urgente si queda poco tiempo).
  - Detalle de la regla de anulación desplegable.
- **Crear / Actualizar:**
  - Abrir y cerrar la visualización del código de grupo `4827`.
  - Copiar código de grupo al portapapeles del dispositivo (con toast feedback).
  - Abrir y cerrar el modal con el plano esquemático del piso 2.
  - Presionar botón principal `Hacer check-in ahora` (avanza a la pantalla 06).
- **Eliminar / Cancelar:**
  - Presionar botón de texto destructivo `Cancelar reserva`.
  - Confirmar en el modal de confirmación `Sí, cancelar`.
  - Opción de "Deshacer" cancelación en el toast de notificación durante 5 segundos.

#### 3. Relaciones entre entidades
- La **Reserva** controla el ciclo de vida del **Cubiculo** asociado.
- La cancelación voluntaria dispara una **TransaccionCuota** de reintegro total.

#### 4. Reglas de negocio visibles en la UI
- Si el contador de tolerancia llega a `00:00` (15:10) sin check-in, el sistema anula la reserva de forma automática y desvía al usuario a la pantalla 18.
- La cancelación voluntaria por parte del usuario devuelve el 100% de las horas a la cuota del usuario y NO genera falta.
- La reserva cancelada libera inmediatamente el cubículo para otros usuarios.

#### 5. Estados de la aplicación
- **Con datos:** Vista con temporizador activo, botón de escaneo y acceso al código.
- **Loading:** Durante la petición asíncrona de cancelación voluntaria (`isCancelling`).
- **Urgente:** Cuando restan menos de 2 minutos en la cuenta regresiva (cambio de estilo visual a warning).
- **Error / Expirado:** Vencimiento del tiempo (navegación automática a pantalla 18).

---

### Pantalla 06: Escanear QR en Puerta (`Screen06_EscanearQR`)
- **Propósito:** Proceso de check-in en la puerta del cubículo mediante el escaneo de la cámara o digitación manual del código de puerta físico.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Reserva activa a validar.
- **Cubiculo / Puerta:** Código esperado (`CIA2-C04`).
- **Camara / Scanner:** Estado del visor, retícula de lectura, animación de escaneo, linterna (encendida/apagada).
- **CodigoPuertaManual:** Cadena alfanumérica ingresada manualmente como alternativa accesible (Heurística 7.3).
- **TemporizadorCheckIn:** Cuenta regresiva unificada persistente.

#### 2. Acciones del usuario
- **Actualizar (Check-in mediante cámara):**
  - Apuntar la cámara y presionar `Hacer check-in con QR` (valida el token del QR en el backend).
  - Encender o apagar la linterna de apoyo.
- **Actualizar (Check-in mediante código manual):**
  - Alternar a modo manual `Escribir código de la puerta`.
  - Digitar el código de la placa (ej. `CIA2-C04`).
  - Presionar `Confirmar código CIA2-C04`.
  - En caso de error, presionar `Volver a intentar`.
- **Navegar:**
  - Presionar `Unirme con código del grupo` (desvía a pantalla 13 para integrantes que no son el titular).
  - Presionar botón de regreso a pantalla 05.

#### 3. Relaciones entre entidades
- El **Token QR** o **CodigoPuerta** escaneado se compara contra la entidad **Cubiculo** asociada a la **Reserva** del usuario autenticado.

#### 4. Reglas de negocio visibles en la UI
- El check-in solo es válido si se realiza dentro de la ventana de 10 minutos (antes de las 15:10).
- El código de la puerta debe coincidir con el cubículo asignado; si no coincide, el sistema rechaza la operación con mensaje de error específico.
- Si el QR escaneado pertenece a otro cubículo del mismo piso, el backend debe detectar el ambiente y redirigir a la pantalla 17.
- El check-in exitoso cambia el estado de la reserva a `En uso`, detiene el temporizador de anulación y registra la hora real de ingreso (ej. `15:04`).

#### 5. Estados de la aplicación
- **Loading / Scanning:** `isScanning` activo, efecto de destello de confirmación y deshabilitación de botones.
- **Con datos:** Cámara activa con retícula guía de 220x220px.
- **Error:** Validación fallida de código de puerta (`No reconocimos ese código`) con banner de error rojo y sugerencia de reintento.

---

### Pantalla 07: Llegada Confirmada y Código de Grupo (`Screen07_LlegadaConfirmada`)
- **Propósito:** Confirmación exitosa del check-in presencial y generación/entrega visible del código de 4 dígitos para que los compañeros se unan.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Estado `En uso`, hora de check-in (`15:04`).
- **CodigoGrupo:** Código numérico de 4 dígitos (`4827`), vigencia (`Válido hasta las 17:00`).
- **Cubiculo:** Puerta (`CIA2-C04`).
- **ListaIntegrantes:**
  - Titular (check-in 15:04, estado `En el cubículo`).
  - Acompañantes (estado `Pendiente` o `En el cubículo` si ya ingresaron el código).
  - Barra de progreso de asistencia (ej. `1 de 3` o `2 de 3`).

#### 2. Acciones del usuario
- **Leer:**
  - Tarjeta de éxito con checkmark verde y resumen de check-in a tiempo.
  - Código de grupo grande en tipografía tabular destacada de 48px.
  - Lista de integrantes con sus badges de estado.
- **Actualizar / Compartir:**
  - Presionar botón `Copiar código` para compartirlo por mensajería.
  - Presionar botón de navegación principal `Ir a mi cubículo` (avanza a la pantalla 08).
- **Leer / Ayuda:**
  - Presionar botón de ayuda sobre el funcionamiento del código de grupo.

#### 3. Relaciones entre entidades
- La **Reserva** se vincula con la lista de **ReservaIntegrante**, reflejando en tiempo real quiénes han completado su registro presencial.

#### 4. Reglas de negocio visibles en la UI
- El código de grupo es válido únicamente durante el bloque horario de la reserva.
- Los integrantes que se unen con el código no consumen cuota propia.
- El titular puede avanzar a la pantalla de control del cubículo en cualquier momento.

#### 5. Estados de la aplicación
- **Con datos:** Vista con código listo para compartir y lista de integrantes actualizada.
- **Error:** Si la sesión se interrumpe, los datos deben persistirse en el backend para poder volver a consultarlos.

---

### Pantalla 08: En Uso y Liberar Cubículo (`Screen08_EnUsoYLiberar`)
- **Propósito:** Pantalla central mientras la sesión de estudio está activa; informa sobre el tiempo transcurrido y restante, y ofrece la acción de liberar anticipadamente para recuperar horas de cuota.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Estado `En uso`, hora de inicio (`15:00`), hora de término programada (`17:00` o `16:00`).
- **MetricasTiempo:**
  - Hora actual de referencia (`15:40`).
  - Tiempo usado (`40 min de 2 h`).
  - Tiempo restante / recuperable (`1 h 20 min recuperables`).
- **CodigoGrupo:** Código visible (`4827`) disponible permanentemente por si llegan compañeros tardíos.
- **Cubiculo:** Puerta `CIA2-C04`.

#### 2. Acciones del usuario
- **Leer:**
  - Hora de fin de bloque en display numérico de 48px (`17:00`).
  - Barra de progreso dual: segmento azul (tiempo usado) vs segmento verde (tiempo recuperable si se libera ahora).
  - Tarjeta de código de grupo con botón de copiado.
  - Banner explicativo sobre el incentivo de recuperación de cuota.
- **Actualizar / Iniciar Liberación:**
  - Presionar el botón destructivo de advertencia `Liberar cubículo ahora` (inicia el flujo de confirmación hacia la pantalla 09).
  - Copiar código de grupo.

#### 3. Relaciones entre entidades
- La **Reserva** calcula dinámicamente el tiempo recuperable en función del reloj del servidor (`Server Time`) frente a `horaFinProgramada`.

#### 4. Reglas de negocio visibles en la UI
- Solo la persona responsable que realizó la reserva con su cuota tiene autorización para liberarla (los acompañantes que intenten hacerlo verán la pantalla 19).
- Si la liberación se produce antes de la hora final, los minutos no usados se calculan y se devuelven al saldo del estudiante.
- El tiempo usado se computa de forma exacta (ej. de 15:00 a 15:40 = 40 minutos).

#### 5. Estados de la aplicación
- **Con datos:** Métricas de tiempo sincronizadas, barras gráficas proporcionales y código visible.
- **Error:** Si la reserva ya venció naturalmente por horario, debe transicionar a estado finalizada.

---

### Pantalla 09: Confirmar Liberación (`Screen09_ConfirmarLiberacion`)
- **Propósito:** Diálogo / paso de confirmación para evitar toques accidentales al liberar el espacio, especificando con exactitud cuánta cuota se reintegrará.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Identificador, cubículo `CIA2-C04`.
- **CalculoReintegro:**
  - Hora proyectada de liberación (`15:40`).
  - Tiempo exacto a devolver a la cuota (`+1 h 20 min` o `+20 min` si el bloque era de 1h).
- **Usuario:** Saldo de cuota a beneficiar.

#### 2. Acciones del usuario
- **Leer:**
  - Tarjeta de confirmación con el beneficio exacto (`Cuota devuelta: +1 h 20 min`).
  - Banner informativo: "Sin falta en tu historial: Liberar a tiempo no genera falta y devuelve tu cuota al instante".
- **Actualizar / Liberar:**
  - Presionar `Sí, liberar cubículo` (ejecuta la mutación de liberación en el backend).
- **Cancelar:**
  - Presionar `Seguir usando el cubículo` o botón atrás (cancela la intención y regresa a la pantalla 08 sin alterar nada).

#### 3. Relaciones entre entidades
- La confirmación genera el cierre de la **Reserva**, la actualización del **Cubiculo** a estado `libre` y una **TransaccionCuota** de tipo `REINTEGRO_LIBERACION`.

#### 4. Reglas de negocio visibles en la UI
- La liberación es irrevocable una vez confirmada.
- Liberar anticipadamente no genera ninguna falta ni penalización; al contrario, es una conducta premiada con el reintegro de cuota.
- El cubículo debe quedar inmediatamente disponible en el sistema para que cualquier otro grupo lo pueda reservar en ese mismo instante.

#### 5. Estados de la aplicación
- **Loading:** Estado `isReleasing` con spinner en el botón mientras se ejecuta la transacción en el servidor.
- **Con datos:** Vista con el resumen del cálculo de horas a recuperar.
- **Error:** Error de concurrencia o fallo de red durante la confirmación.

---

### Pantalla 10: Espacio Liberado Exitosamente (`Screen10_EspacioLiberado`)
- **Propósito:** Pantalla de cierre del flujo de uso del cubículo; confirma la finalización del servicio y el abono efectivo de las horas a la cuenta del estudiante.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Estado final `Liberada`.
- **Cubiculo:** Puerta `CIA2-C04` (ahora en estado `libre`).
- **LiquidacionReserva:**
  - Hora de liberación registrada (`15:40`).
  - Tiempo efectivamente usado (`40 min`).
  - Cuota devuelta acreditada (`+1 h 20 min devueltos a tu cuota`).

#### 2. Acciones del usuario
- **Leer:**
  - Resumen verde con badge de éxito y desglose de horas devueltas.
- **Navegar:**
  - Presionar `Ver mi uso y cuota` (navega a pantalla 11).
  - Presionar `Buscar otro cubículo` (retorna a pantalla 01).

#### 3. Relaciones entre entidades
- Entidad **Reserva** en estado terminal `Liberada`. La **TransaccionCuota** ya impactó el saldo del **Usuario**.

#### 4. Reglas de negocio visibles en la UI
- La reserva ya no es activa; la pestaña "Mis reservas" dejará de mostrar un indicador de cubículo en uso.
- El saldo del estudiante refleja el reintegro de manera inmediata.

#### 5. Estados de la aplicación
- **Con datos:** Comprobante de liberación exitoso.

---

### Pantalla 11: Mi Uso y Cuota (`Screen11_MiUsoYCuota`)
- **Propósito:** Panel de control personal del estudiante sobre su saldo de horas disponibles (diaria y semanal), su historial de faltas y su registro de reservas anteriores.

#### 1. Entidades de datos que se muestran o manipulan
- **CuotaUsuario:**
  - Cuota diaria: Límite (`2 h`), usado (`40 min`), disponible (`1 h 20 min disponibles`).
  - Cuota semanal: Límite (`6 h`), usado (`40 min`), disponible (`5 h 20 min disponibles`).
  - Porcentajes de consumo y barras de progreso visuales.
- **HistorialFaltas:**
  - Contador de faltas acumuladas en el ciclo (`1 de 3 en el ciclo`).
- **HistorialReservas:**
  - Lista de reservas previas (ej. `Cubículo 4 · CIA Piso 2 · Liberada a las 15:40 · de 15:00 a 17:00 · Cuota devuelta +1 h 20 min`).

#### 2. Acciones del usuario
- **Leer:**
  - Barras gráficas de consumo diario y semanal con etiquetas de tiempo usado y libre.
  - Indicador de faltas con botón de ayuda para consultar la política de sanciones.
  - Tarjetas de historial reciente con badge de estado (`Liberada`, `Anulada`, etc.).
- **Actualizar / Reordenar:**
  - Presionar `Reservar de nuevo` en un elemento del historial (clona los parámetros y salta a la pantalla 03).
  - Presionar `Ver detalle de devolución` (navega a pantalla 12).
  - Presionar botón principal `Buscar otro cubículo` (navega a pantalla 01).

#### 3. Relaciones entre entidades
- Un **Usuario** posee una cuenta de **CuotaUsuario**, un contador de **Faltas** dentro de un **CicloAcademico**, y múltiples registros en el historial de **Reservas**.

#### 4. Reglas de negocio visibles en la UI
- La cuota diaria máxima es de 2 horas y la cuota semanal máxima es de 6 horas.
- Las horas devueltas por liberación anticipada se acreditan tanto al saldo diario como al semanal.
- El límite de faltas por ciclo académico es 3; alcanzar 3 faltas provoca el bloqueo de reservas por 7 días.

#### 5. Estados de la aplicación
- **Loading:** Carga de métricas de cuotas e historial de reservas del usuario.
- **Con datos:** Balances actualizados y lista de tarjetas de historial con botones funcionales.
- **Vacío:** Si el estudiante es nuevo en el ciclo y no tiene reservas en el historial (muestra saldo completo de 2h y 6h).
- **Error:** Falla al sincronizar el estado de la cuota con el servidor.

---

### Pantalla 12: Detalle de Devolución de Horas (`Screen12_DetalleDevolucion`)
- **Propósito:** Auditoría y transparencia financiera/temporal de una reserva liberada; explica al milímetro cómo se liquidaron los minutos y por qué se devolvió la cuota.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Identificador, cubículo `CIA2-C04`.
- **DesgloseAuditoria:**
  - Bloque original pactado (`15:00 a 17:00`).
  - Hora real de check-in (`15:04 a tiempo`).
  - Hora de liberación registrada (`15:40`).
  - Tiempo total facturado / usado (`40 min`).
  - Tiempo devuelto a favor del estudiante (`+1 h 20 min a tu favor`).
  - Evento de mantenimiento técnico registrado (`15:52 a 15:55 sin cargo`).
- **GraficoCuota:** Proporción 33.3% usado (azul) vs 66.7% libre devuelto (verde).

#### 2. Acciones del usuario
- **Leer:**
  - Cronología completa de eventos de la reserva.
  - Confirmación de que el mantenimiento técnico posterior no tuvo impacto en su cuota.
- **Navegar:**
  - Presionar `Volver a Mi uso` (retorna a pantalla 11).
  - Presionar `Buscar otro cubículo` (retorna a pantalla 01).

#### 3. Relaciones entre entidades
- Una **Reserva** se vincula con sus registros de auditoría de tiempo y posibles eventos de **Mantenimiento** asociados al mismo cubículo en horarios adyacentes.

#### 4. Reglas de negocio visibles en la UI
- Las revisiones de mantenimiento realizadas por el personal universitario son siempre "sin cargo" para los alumnos.
- El reintegro de cuota es automático e inmediato tras el evento de liberación.

#### 5. Estados de la aplicación
- **Con datos:** Vista analítica detallada de la transacción temporal.

---

### Pantalla 13: Unirme a un Grupo (`Screen13_UnirmeAGrupo`)
- **Propósito:** Flujo para los estudiantes acompañantes que llegan al cubículo y deben registrar su check-in mediante el PIN de 4 dígitos proporcionado por el titular.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva (Del grupo):** Identificada por el cubículo y bloque horario activo.
- **PinInput:** Código de 4 dígitos ingresado por el acompañante (por defecto `4827`).
- **EstadoValidacion:** Mensaje de error si el PIN no coincide con ninguna reserva activa en ese cubículo.

#### 2. Acciones del usuario
- **Crear / Actualizar (Check-in de integrante):**
  - Escribir los 4 dígitos del código en casillas numéricas interactivas (con máscara y limitación de solo números).
  - Presionar `Unirme al grupo ahora` (valida el código y asocia al usuario a la reserva grupal).
  - En caso de error, presionar `Volver a intentar`.
- **Navegar:**
  - Presionar `Volver a escanear QR` (regresa a pantalla 06 si prefiere escanear).

#### 3. Relaciones entre entidades
- El **Usuario** actual se añade como un **ReservaIntegrante** con rol `ACOMPANANTE` dentro de la **Reserva** del titular.

#### 4. Reglas de negocio visibles en la UI
- Unirse como acompañante **NO descuenta tiempo** de la cuota diaria ni semanal del estudiante que se une.
- El PIN debe tener exactamente 4 dígitos y corresponder a una reserva que esté en estado `Confirmada` o `En uso`.
- No se permite unirse si el cubículo ya alcanzó su capacidad máxima de integrantes autorizados (máximo 4 personas).

#### 5. Estados de la aplicación
- **Loading:** Estado `isJoining` mientras el servidor valida el código y la capacidad del cubículo.
- **Con datos:** Formulario de 4 casillas con dígitos tabulares grandes de 48px.
- **Error:** PIN no reconocido o cubículo lleno (`No reconocimos ese código. Pídele de nuevo el código a la responsable del grupo`) con banner rojo.

---

### Pantalla 14: Confirmación de Unión al Grupo (`Screen14_TeUnisteAlGrupo`)
- **Propósito:** Comprobante de check-in exitoso para el acompañante y visualización de normas de convivencia del espacio de estudio.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Cubículo `CIA2-C04`, bloque horario, código utilizado (`4827`), hora de ingreso (`15:04`).
- **Integrantes:** Número de personas registradas en el cubículo (`2 de 3 en el cubículo`).
- **NormasCubículo:** Reglas de volumen de voz moderado y horario de salida ordenado.

#### 2. Acciones del usuario
- **Leer:**
  - Comprobante verde con checkmark y confirmación de llegada registrada.
  - Banner informativo: "Cuota protegida: Esta reserva pertenece a la responsable del grupo. No se descuenta tu cuota semanal".
  - Desplegar y leer acordeón con las "Normas del cubículo CIA".
- **Navegar:**
  - Presionar `Ir a mi cubículo` (navega a la pantalla 08).

#### 3. Relaciones entre entidades
- El registro de **ReservaIntegrante** cambia a estado `REGISTRADO`.

#### 4. Reglas de negocio visibles en la UI
- El acompañante está validado en la reserva, pero sus permisos están restringidos (no es el dueño de la cuota).

#### 5. Estados de la aplicación
- **Con datos:** Comprobante exitoso y acordeón desplegable.

---

### Pantalla 15: Horas Insuficientes — Caso Alterno (`Screen15_HorasInsuficientes`)
- **Propósito:** Manejo preventivo del caso de borde cuando el estudiante intenta reservar un bloque de 2 horas pero solo dispone de 1 hora libre en su cuota diaria.

#### 1. Entidades de datos que se muestran o manipulan
- **CuotaUsuario:**
  - Cuota libre hoy: `1 h libre`.
  - Cuota usada: `1 h usada de 2 h`.
  - Requerimiento del bloque deseado: `2 h`.
- **ReservaIntentada:** Cubículo 4, bloque `15:00 a 17:00` (2 horas).
- **OpcionSugerida:** Bloque reducido de 1 hora (`15:00 a 16:00`).

#### 2. Acciones del usuario
- **Leer:**
  - Tarjeta de error/alerta explicando que le queda 1h y el bloque requiere 2h.
  - Gráfico de barra de cuota partida al 50%.
  - Detalle desplegable de la política de cuota (máximo 2h al día y 6h a la semana).
- **Actualizar / Resolver (Acción correctiva sugerida):**
  - Presionar `Reservar de 15:00 a 16:00` (ajusta el bloque horario automáticamente a 1 hora y avanza a la pantalla 04).
- **Navegar:**
  - Presionar `Elegir otro bloque horario` (retorna a pantalla 01).
  - Presionar `Volver a mi reserva` (retorna a pantalla 03).

#### 3. Relaciones entre entidades
- Comparación en backend entre la duración del **HorarioBloque** solicitado y el saldo remanente en **CuotaUsuario**.

#### 4. Reglas de negocio visibles en la UI
- El sistema no permite sobregiros ni saldos negativos de cuota.
- El sistema debe ofrecer alternativas viables (degradación elegante: ofrecer 1 hora en lugar de bloquear el proceso por completo).

#### 5. Estados de la aplicación
- **Con datos:** Explicación del déficit de cuota y solución en 1 toque.
- **Loading:** Durante la confirmación del bloque alternativo de 1 hora (`isReserving`).

---

### Pantalla 16: Espacio Ya Reservado — Conflicto de Concurrencia (`Screen16_EspacioYaReservado`)
- **Propósito:** Manejo amigable y con salida rápida ante colisiones de concurrencia cuando dos grupos intentan confirmar el mismo cubículo casi simultáneamente.

#### 1. Entidades de datos que se muestran o manipulan
- **CubiculoConflictivo:** Cubículo 4 (estado cambiado a `Ocupado`/`Reservado` por otro grupo).
- **CubiculoAlternativo:** Cubículo 6 (disponible en el mismo edificio CIA Piso 2 y mismo bloque horario).
- **CuotaUsuario:** Notificación de que la cuota del estudiante sigue intacta (`2 h de 2 h intactas`).
- **HorarioBloqueSiguiente:** Próximo bloque libre si prefiere esperar (`17:30 a 19:30`).

#### 2. Acciones del usuario
- **Leer:**
  - Notificación de que otro grupo confirmó el cubículo milisegundos antes.
  - Recomendación de cubículo libre alternativo (Cubículo 6).
- **Actualizar / Resolver (Recuperación en 1 toque):**
  - Presionar `Elegir Cubículo 6 libre` (actualiza la selección al Cubículo 6 y retorna a la pantalla 02 para continuar el flujo).
  - Presionar `Elegir otro bloque horario` (regresa a pantalla 01).

#### 3. Relaciones entre entidades
- Control de concurrencia optimista/pesimista sobre la entidad **Cubiculo**.

#### 4. Reglas de negocio visibles en la UI
- En caso de conflicto de confirmación (HTTP 409 Conflict), la cuota del usuario perdedor no se debita bajo ninguna circunstancia.
- El sistema debe consultar de inmediato el inventario del mismo piso y ofrecer automáticamente una alternativa disponible sin obligar al usuario a reiniciar desde cero.

#### 5. Estados de la aplicación
- **Con datos / Error controlado:** Tarjeta de aviso de colisión con botón de adopción inmediata de alternativa.

---

### Pantalla 17: QR de Otro Ambiente — Escaneo Erróneo (`Screen17_QROtroAmbiente`)
- **Propósito:** Guía de orientación espacial cuando el estudiante escanea por error la puerta de un cubículo contiguo distinto al que tiene asignado.

#### 1. Entidades de datos que se muestran o manipulan
- **ReservaActiva:** Cubículo 4 asignado (puerta `CIA2-C04`).
- **CubiculoEscaneado:** Cubículo 6 (puerta errónea escaneada).
- **PlanoPasillo:** Plano esquemático del pasillo indicando las puertas `C-02` (Ocupado), `C-04` (Tu sitio en azul), `C-05` (Libre) y `C-06` (Otro QR en rojo).
- **TemporizadorCheckIn:** Cuenta regresiva que sigue corriendo (vence a las 15:10).
- **InputManualPuerta:** Opción de escribir manualmente el código de la puerta `CIA2-C04`.

#### 2. Acciones del usuario
- **Leer:**
  - Mensaje de orientación: "Este QR es del Cubículo 6. Tu reserva está en el Cubículo 4 (puerta CIA2-C04), dos puertas a la izquierda".
  - Ver el mapa esquemático de las puertas del pasillo.
- **Actualizar / Reintentar:**
  - Presionar `Volver a escanear Cubículo 4` (regresa a la cámara en la pantalla 06).
  - Presionar `¿El QR no se lee? Usar código de puerta` (despliega campo de texto para ingresar `CIA2-C04`).
  - Digitar el código de puerta y presionar `Confirmar código CIA2-C04`.

#### 3. Relaciones entre entidades
- Comparación entre el identificador del **Cubiculo** leído del QR físico frente al **Cubiculo** de la **Reserva** del usuario.

#### 4. Reglas de negocio visibles en la UI
- La cuenta regresiva de check-in NO se detiene por haber escaneado el QR equivocado.
- Si el usuario no llega a su cubículo correcto antes de las 15:10, la reserva se anulará automáticamente.
- El código manual permite salvar problemas de deterioro físico del código QR adhesivo en la puerta.

#### 5. Estados de la aplicación
- **Con datos:** Vista de error pedagógica con plano orientativo.
- **Loading:** Validación del código manual ingresado (`isValidating`).
- **Error:** Si en el formulario manual ingresa nuevamente un código que no corresponde a la puerta CIA2-C04.

---

### Pantalla 18: Reserva Anulada por Inasistencia (`Screen18_ReservaAnulada`)
- **Propósito:** Notificación de sanción y anulación automática al vencer la tolerancia de 10 minutos (15:10) sin haber registrado check-in.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Estado final `Anulada`. Motivo: `Sin check-in hasta las 15:10`.
- **Cubiculo:** Puerta `CIA2-C04` (liberado automáticamente para otros).
- **CuotaUsuario:** Saldo protegido (`2 h intactas`, no se cobra la cuota por inasistencia).
- **HistorialFaltas:** Registro de falta incrementado (`1 de 3 en el ciclo`).
- **ReglaSanciones:** Explicación de que 3 faltas en el ciclo bloquean reservas por 7 días.

#### 2. Acciones del usuario
- **Leer:**
  - Notificación roja de anulación con desglose de la causa y hora (15:10).
  - Confirmación de que las horas no fueron descontadas.
  - Indicador de faltas acumuladas en el ciclo.
  - Desplegar y leer la "Regla de faltas".
- **Navegar:**
  - Presionar `Buscar otro cubículo` (retorna a pantalla 01).
  - Presionar `Ver Mis reservas` (retorna a pantalla 05).

#### 3. Relaciones entre entidades
- Un evento de anulación por temporizador cambia la **Reserva** a `Anulada`, libera el **Cubiculo**, reincorpora cualquier cuota retenida y genera un registro de **Falta** asociado al **Usuario** en el **CicloAcademico** vigente.

#### 4. Reglas de negocio visibles en la UI
- La tolerancia es de exactamente 10 minutos tras el inicio del bloque (15:00 a 15:10).
- La anulación por inasistencia **NO descuenta cuota** de horas, pero **SÍ aplica 1 falta** al historial del titular.
- Si el estudiante acumula 3 faltas en el ciclo académico, el backend debe marcar al usuario con estado de sanción y bloquear nuevas reservas por 7 días calendario.
- El cubículo queda liberado de inmediato para que otros estudiantes lo utilicen.

#### 5. Estados de la aplicación
- **Con datos / Estado de error/sanción:** Presentación de la penalización con enlaces de salida para volver a empezar.

---

### Pantalla 19: Solo la Responsable Libera — Permisos de Rol (`Screen19_SoloResponsableLibera`)
- **Propósito:** Control de acceso y autorización cuando un integrante acompañante intenta presionar el botón de liberar el cubículo.

#### 1. Entidades de datos que se muestran o manipulan
- **Reserva:** Cubículo `CIA2-C04`, integrantes (`3 integrantes`), tiempo restante (`Quedan 1 h 20 min`).
- **UsuarioActual:** Acompañante sin privilegios de liberación.
- **CuotaPersonal:** Estado de la cuota del acompañante (`Intacta / Sin cambios`).
- **AvisoResponsable:** Estado de notificación enviada a la titular (`Aviso enviado a la responsable`).

#### 2. Acciones del usuario
- **Leer:**
  - Mensaje de restricción de permisos: "No puedes liberar este cubículo. Solo la responsable que hizo la reserva con su cuota puede liberarlo".
  - Barra de tiempo restante de la reserva.
  - Detalle desplegable sobre por qué la cuota del acompañante está protegida.
- **Crear / Notificar:**
  - Presionar `Enviar aviso a la responsable` (despacha un mensaje/notificación a la titular pidiéndole que libere el cubículo).
- **Navegar:**
  - Presionar `Volver a mi cubículo` (retorna a la pantalla 08).

#### 3. Relaciones entre entidades
- Verificación de propiedad (*ownership*): `Reserva.responsableUsuarioId == CurrentUser.id`.
- La acción de notificar crea una entidad **Notificacion** entre el acompañante y el titular.

#### 4. Reglas de negocio visibles en la UI
- Principio de correspondencia de cuota: quien aporta la cuota es quien tiene la potestad exclusiva de liberarla y recibir el reintegro.
- Los acompañantes tienen prohibido ejecutar la mutación de liberación (`HTTP 403 Forbidden` si se intenta vía API).
- El sistema provee un canal de comunicación asíncrono para que el grupo coordine la salida anticipada.

#### 5. Estados de la aplicación
- **Con datos / Acceso denegado amigable:** Restricción explicada claramente con opción de notificación funcional.
- **Feedback:** Botón de aviso cambia a estado deshabilitado con badge `Responsable avisada` tras presionar.

---

### Componentes Globales Transversales

#### A. Barra Superior (`AppHeader`)
- **Datos:** Título contextual de la pantalla actual, isotipo CUPO, botón de navegación hacia atrás (si aplica), botón de acceso directo a la cuenta de usuario.
- **Acciones:** Regresar a la pantalla anterior; abrir la hoja de perfil `ProfileSheet`.

#### B. Barra Inferior de 4 Pestañas (`BottomNavigation`)
- **Pestañas:**
  1. `Buscar` (pantallas 01, 02, 03, 04, 15, 16).
  2. `Mis reservas` (pantallas 05, 08, 09, 10, 18, 19) — muestra un indicador de punto activo si hay reserva en curso.
  3. `Escanear` (pantallas 06, 07, 13, 14, 17).
  4. `Mi uso` (pantallas 11, 12).
- **Acciones:** Navegación directa entre los 4 módulos funcionales principales de la aplicación.

#### C. Hoja de Perfil de Usuario (`ProfileSheet`)
- **Datos:** Correo PUCP (`mrosass@pucp.edu.pe`), saldo de cuota hoy (`1 h 20 min de 2 h` o `2 h de 2 h`), saldo semanal (`5 h 20 min de 6 h` o `6 h de 6 h`), contador de faltas (`1 de 3 en el ciclo`).
- **Acciones:** Accesos rápidos a `Ver mis reservas`, `Ver mi uso y cuota`, `Unirme con código del grupo`, `Ayuda y preguntas frecuentes` y `Reiniciar recorrido de prueba`.

#### D. Hojas de Ayuda y FAQ (`HelpBottomSheet` y `FaqBottomSheet`)
- **Datos:** Temas de ayuda normativa:
  - *Tolerancia de check-in:* 10 minutos (15:00 a 15:10).
  - *Cuota de hoy:* 2 horas al día, 6 horas a la semana, reintegro inmediato.
  - *Código del grupo:* 4 dígitos numéricos para acompañantes sin gasto de cuota.
  - *Faltas:* 3 faltas en el ciclo = 7 días de suspensión.
- **Acciones:** Lectura de guías paso a paso; acordeón interactivo de preguntas frecuentes.

---

## 3. FORMATO DE SALIDA REQUERIDO

---

### ENTITIES (Lista de Entidades con Campos y Tipos)

```typescript
// ==========================================
// 1. USUARIO (Estudiante PUCP)
// ==========================================
Entity Usuario {
  id: UUID                          // Clave primaria única
  codigoPucp: String(8)             // Código de estudiante de 8 dígitos (ej. "20201234") - Único, No Nulo
  correoPucp: String                // Correo institucional (ej. "mrosass@pucp.edu.pe") - Único, No Nulo
  nombres: String                   // Nombres completos del estudiante - No Nulo
  apellidos: String                 // Apellidos completos - No Nulo
  rol: Enum('ESTUDIANTE', 'ADMIN')  // Rol en el sistema (por defecto 'ESTUDIANTE') - No Nulo
  estadoSancion: Enum(              // Estado disciplinario del alumno
    'ACTIVO',                       // Habilitado para reservar
    'BLOQUEADO_TEMPORAL'            // Suspendido por 7 días tras acumular 3 faltas
  ) - Default: 'ACTIVO'
  finBloqueoSancion: DateTime?      // Fecha/hora exacta hasta la que rige la sanción de 7 días (Nulo si ACTIVO)
  cicloAcademicoActual: String(7)   // Ciclo vigente (ej. "2026-1") - No Nulo
  createdAt: DateTime               // Fecha de registro en el sistema
  updatedAt: DateTime               // Última modificación
}

// ==========================================
// 2. CUOTA_USUARIO (Bolsa de Horas por Alumno)
// ==========================================
Entity CuotaUsuario {
  id: UUID                          // Clave primaria
  usuarioId: UUID                   // Clave foránea -> Usuario.id (1 a 1 por ciclo) - No Nulo, Único
  cicloAcademico: String(7)         // Ciclo académico de vigencia - No Nulo
  
  // Límites normativos institucionales
  cuotaDiariaMaxMinutos: Integer    // Límite diario en minutos (Default: 120 minutos = 2 horas)
  cuotaSemanalMaxMinutos: Integer   // Límite semanal en minutos (Default: 360 minutos = 6 horas)
  
  // Saldos consumidos en el período corriente
  minutosUsadosHoy: Integer         // Minutos consumidos en la fecha actual (Default: 0, máx: 120)
  minutosUsadosSemana: Integer      // Minutos consumidos en la semana corriente (Default: 0, máx: 360)
  
  fechaUltimoReinicioDiario: Date   // Fecha del último reset a las 00:00 (para reiniciar minutosUsadosHoy)
  fechaUltimoReinicioSemanal: Date  // Fecha del último reset semanal (lunes 00:00 para minutosUsadosSemana)
  
  updatedAt: DateTime
}

// ==========================================
// 3. FALTA (Inasistencias a Reservas)
// ==========================================
Entity Falta {
  id: UUID                          // Clave primaria
  usuarioId: UUID                   // Clave foránea -> Usuario.id - No Nulo
  reservaId: UUID                   // Clave foránea -> Reserva.id que originó la falta - No Nulo, Único
  cicloAcademico: String(7)         // Ciclo en que ocurrió (ej. "2026-1") - No Nulo
  numeroFaltaEnCiclo: Integer       // Secuencia acumulada en el ciclo (1, 2 o 3) - No Nulo
  motivo: Enum(
    'NO_CHECK_IN_TOLERANCIA'        // No escanear QR dentro de los 10 min de tolerancia
  ) - No Nulo
  fechaHoraRegistro: DateTime       // Timestamp exacto de la infracción (ej. 15:10:00)
  aplicoBloqueo: Boolean            // True si esta falta (3ra) gatilló la suspensión de 7 días
  finBloqueoResultante: DateTime?   // Fecha/hora de expiración del castigo si aplicoBloqueo = true
}

// ==========================================
// 4. EDIFICIO (Pabellón o Zona Universitaria)
// ==========================================
Entity Edificio {
  id: UUID                          // Clave primaria
  codigo: String(10)                // Código institucional (ej. "CIA", "CCSS") - Único, No Nulo
  nombre: String                    // Nombre legible (ej. "Complejo de Innovación Académica", "Ciencias Sociales")
  activo: Boolean                   // Si está habilitado para reservas - Default: true
}

// ==========================================
// 5. PISO (Nivel arquitectónico del Edificio)
// ==========================================
Entity Piso {
  id: UUID                          // Clave primaria
  edificioId: UUID                  // Clave foránea -> Edificio.id - No Nulo
  numeroPiso: Integer               // Número de piso (ej. 1, 2) - No Nulo
  nombrePlano: String               // Etiqueta (ej. "Piso 2", "Piso 1")
  mapaEsquemaUrl: String?           // URL del recurso SVG o vector del plano
  activo: Boolean                   // Default: true
}

// ==========================================
// 6. CUBICULO (Ambiente de Estudio Físico)
// ==========================================
Entity Cubiculo {
  id: UUID                          // Clave primaria
  pisoId: UUID                      // Clave foránea -> Piso.id - No Nulo
  numero: String(4)                 // Número visual (ej. "1", "2", "4", "6", "8") - No Nulo
  codigoPuerta: String(20)          // Código físico grabado en la placa (ej. "CIA2-C04", "CIA2-C06") - Único, No Nulo
  capacidadMaxima: Integer          // Aforo máximo de estudiantes (Default: 4) - No Nulo
  capacidadMinima: Integer          // Aforo mínimo exigido para reservar (Default: 2) - No Nulo
  equipamiento: String              // Descripción de dotación (ej. "Pizarra acrílica y 2 enchufes", "Luz natural")
  estadoOperativo: Enum(            // Condición física y de servicio
    'OPERATIVO',                    // En funcionamiento regular
    'EN_MANTENIMIENTO',             // Bloqueado temporalmente por personal técnico
    'FUERA_DE_SERVICIO'             // Deshabilitado por avería o inventario
  ) - Default: 'OPERATIVO'
  qrTokenHash: String               // Hash criptográfico rotativo o estático asignado al QR físico de la puerta
  activo: Boolean                   // Default: true
}

// ==========================================
// 7. HORARIO_BLOQUE (Ventanas de Reserva Disponibles)
// ==========================================
Entity HorarioBloque {
  id: UUID                          // Clave primaria
  horaInicio: Time                  // Hora de inicio (ej. 15:00:00) - No Nulo
  horaFin: Time                     // Hora de fin (ej. 16:00:00, 17:00:00) - No Nulo
  duracionMinutos: Integer          // Duración exacta en minutos (60 o 120 minutos) - No Nulo
  activo: Boolean                   // Default: true
}

// ==========================================
// 8. RESERVA (Transacción Central de Ocupación)
// ==========================================
Entity Reserva {
  id: UUID                          // Clave primaria única
  cubiculoId: UUID                  // Clave foránea -> Cubiculo.id - No Nulo
  responsableUsuarioId: UUID        // Clave foránea -> Usuario.id (Titular que aporta la cuota) - No Nulo
  
  // Tiempos programados
  fecha: Date                       // Fecha de la reserva (ej. 2026-11-21) - No Nulo
  horaInicioProgramada: DateTime    // Timestamp de inicio programado (ej. 2026-11-21 15:00:00) - No Nulo
  horaFinProgramada: DateTime       // Timestamp de fin programado (ej. 2026-11-21 17:00:00) - No Nulo
  toleranciaLimiteCheckIn: DateTime // Límite para escanear QR: horaInicio + 10 min (ej. 2026-11-21 15:10:00) - No Nulo
  
  // Tiempos reales ejecutados
  horaCheckInReal: DateTime?        // Momento exacto en que se leyó el QR o se digitó la puerta (ej. 15:04:12)
  horaLiberacionReal: DateTime?     // Momento en que se confirmó la liberación anticipada o fin (ej. 15:40:00)
  
  // Contabilidad de minutos y cuota
  minutosReservadosOriginal: Integer // 60 o 120 minutos comprometidos inicialmente
  minutosEfectivamenteUsados: Integer? // Minutos reales transcurridos desde inicio hasta liberación
  minutosReintegradosCuota: Integer?   // Minutos no usados devueltos a la cuota (ej. 80 min = 1h 20min)
  
  // Mecanismo de grupo
  codigoGrupo: String(4)            // PIN numérico aleatorio de 4 dígitos (ej. "4827") - No Nulo
  cantidadPersonasProgramadas: Integer // Aforo declarado por el titular (2 a 4) - No Nulo
  
  // Máquina de estados
  estado: Enum(
    'CONFIRMADA',                   // Creada con cuota retenida, esperando check-in presencial
    'EN_USO',                       // Check-in completado exitosamente a tiempo
    'LIBERADA',                     // Finalizada anticipadamente por la responsable; cuota devuelta
    'FINALIZADA_HORA',              // Concluida al llegar naturalmente a la horaFinProgramada
    'CANCELADA_USUARIO',            // Cancelada voluntariamente por el usuario antes del check-in
    'ANULADA_INASISTENCIA'          // Tolerancia de 10 min vencida sin check-in; suma falta
  ) - Default: 'CONFIRMADA'
  
  motivoCancelacionOAnulacion: String? // Detalle descriptivo de auditoría
  createdAt: DateTime               // Timestamp de creación
  updatedAt: DateTime               // Timestamp de última actualización
}

// ==========================================
// 9. RESERVA_INTEGRANTE (Miembros del Grupo)
// ==========================================
Entity ReservaIntegrante {
  id: UUID                          // Clave primaria
  reservaId: UUID                   // Clave foránea -> Reserva.id - No Nulo
  usuarioId: UUID                   // Clave foránea -> Usuario.id - No Nulo
  rol: Enum(
    'RESPONSABLE',                  // Titular creador que aportó la cuota
    'ACOMPANANTE'                   // Integrante añadido mediante código de grupo (no gasta cuota)
  ) - No Nulo
  estadoCheckIn: Enum(
    'PENDIENTE',                    // Aún no ha ingresado el código
    'REGISTRADO_PRESENTE'           // Check-in presencial confirmado
  ) - Default: 'PENDIENTE'
  horaRegistroCheckIn: DateTime?    // Timestamp de confirmación de asistencia
  createdAt: DateTime
}

// ==========================================
// 10. TRANSACCION_CUOTA (Libro Mayor de Auditoría de Minutos)
// ==========================================
Entity TransaccionCuota {
  id: UUID                          // Clave primaria
  usuarioId: UUID                   // Clave foránea -> Usuario.id - No Nulo
  reservaId: UUID?                  // Clave foránea -> Reserva.id (Nulo en resets automáticos)
  tipoOperacion: Enum(
    'DEBITO_RESERVA',               // Retención de minutos al crear reserva (-60 o -120 min)
    'REINTEGRO_LIBERACION',         // Devolución inmediata por salida anticipada (+minutos no usados)
    'REINTEGRO_CANCELACION',        // Devolución del 100% por cancelación antes de check-in
    'REINTEGRO_ANULACION',          // Devolución del 100% por anulación a los 10 min
    'REAJUSTE_ADMINISTRATIVO',      // Modificación manual por soporte o reclamo
    'REINICIO_DIARIO',              // Reset automático a las 00:00
    'REINICIO_SEMANAL'              // Reset automático los lunes a las 00:00
  ) - No Nulo
  minutosAfectados: Integer         // Valor con signo: negativo para débitos, positivo para reintegros
  saldoDiarioResultanteMinutos: Integer  // Saldo disponible que quedó tras la operación
  saldoSemanalResultanteMinutos: Integer // Saldo semanal disponible que quedó tras la operación
  descripcion: String               // Explicación humana legible (ej. "Reintegro por liberación Cubículo 4")
  createdAt: DateTime               // Timestamp inmutable de la transacción
}

// ==========================================
// 11. NOTIFICACION (Alertas y Avisos entre Estudiantes)
// ==========================================
Entity Notificacion {
  id: UUID                          // Clave primaria
  emisorUsuarioId: UUID             // Clave foránea -> Usuario.id (quien origina el aviso) - No Nulo
  receptorUsuarioId: UUID           // Clave foránea -> Usuario.id (destinatario) - No Nulo
  reservaId: UUID                   // Clave foránea -> Reserva.id - No Nulo
  tipo: Enum(
    'SOLICITUD_LIBERACION',         // Acompañante solicita a la titular que libere el cubículo
    'RECORDATORIO_CHECKIN',         // Alerta push cuando quedan 3 min de tolerancia
    'CONFIRMACION_ASISTENCIA'       // Aviso cuando un compañero ingresa el código 4827
  ) - No Nulo
  mensaje: String                   // Texto descriptivo del aviso
  leido: Boolean                    // Default: false
  createdAt: DateTime
}

// ==========================================
// 12. MANTENIMIENTO_CUBICULO (Bloqueos e Incidencias Técnicas)
// ==========================================
Entity MantenimientoCubiculo {
  id: UUID                          // Clave primaria
  cubiculoId: UUID                  // Clave foránea -> Cubiculo.id - No Nulo
  horaInicio: DateTime              // Inicio del mantenimiento (ej. 15:52) - No Nulo
  horaFin: DateTime                 // Fin del mantenimiento (ej. 15:55) - No Nulo
  tipo: Enum(
    'REVISION_TECNICA',             // Enchufes, red, pantalla
    'LIMPIEZA_EXPRESS',             // Pizarra acrílica, tachos
    'REPARACION_MAYOR'              // Mobiliario, puerta
  ) - No Nulo
  esSinCargo: Boolean               // Siempre true (auditoría para que nunca afecte al alumno)
  observaciones: String?            // Notas del personal de mantenimiento
}
```

---

### ACTIONS (Lista de Operaciones por Entidad con Inputs y Outputs)

#### 1. Entidad: `Usuario`
- `GET /api/v1/usuarios/me`
  - **Propósito:** Obtener el perfil del usuario autenticado, estado de sanción y saldos consolidados de cuotas.
  - **Inputs:** Token Bearer en Header.
  - **Outputs:** `{ id, codigoPucp, correoPucp, nombres, apellidos, estadoSancion, finBloqueoSancion, cuotas: { disponibleHoyMinutos, disponibleSemanaMinutos, faltasCiclo } }`
- `GET /api/v1/usuarios/me/sanciones`
  - **Propósito:** Consultar el detalle de faltas acumuladas y sanciones activas en el ciclo.
  - **Inputs:** Token Bearer.
  - **Outputs:** `{ faltasAcumuladas: 1, maxFaltasPermitidas: 3, estadoSancion: "ACTIVO", historial: [Falta] }`

#### 2. Entidad: `Cubiculo` / `Disponibilidad`
- `GET /api/v1/zonas/disponibilidad`
  - **Propósito:** Pantalla 01. Consultar resumen de cubículos libres agrupados por edificio y piso según filtros.
  - **Inputs:** Query params: `fecha: Date`, `horaInicio: Time`, `horaFin: Time`, `personas: Integer`.
  - **Outputs:** `[ { edificio: "CIA", piso: 2, cubiculosLibres: 2, detalle: "Cubículo 4 y 6 libres" }, { edificio: "Ciencias Sociales", piso: 1, cubiculosLibres: 0, proximoBloqueLibre: "17:30 a 19:30" } ]`
- `GET /api/v1/edificios/{edificioId}/pisos/{pisoId}/plano`
  - **Propósito:** Pantalla 02. Obtener el estado en tiempo real de todos los cubículos de un piso específico para el plano interactivo.
  - **Inputs:** Path params `edificioId`, `pisoId`; Query params: `fecha: Date`, `horaInicio: Time`, `horaFin: Time`.
  - **Outputs:** `{ piso: "Piso 2", esquemaUrl: string, cubiculos: [ { id: "C4", numero: "4", codigoPuerta: "CIA2-C04", capacidad: 4, equipamiento: "Pizarra y 2 enchufes", estado: "libre" | "ocupado" | "reservado" | "revision", ocupadoHasta: Time? } ] }`

#### 3. Entidad: `Reserva`
- `POST /api/v1/reservas`
  - **Propósito:** Pantalla 03. Crear y confirmar formalmente una nueva reserva.
  - **Inputs:** Body: `{ cubiculoId: UUID, fecha: Date, horaInicio: Time, horaFin: Time, cantidadPersonas: Integer }`.
  - **Outputs:** `{ reservaId: UUID, codigoGrupo: "4827", estado: "CONFIRMADA", codigoPuerta: "CIA2-C04", horaInicio: DateTime, horaFin: DateTime, toleranciaLimite: "15:10:00", cuotaDescontadaMinutos: 120, cuotaLibreRestanteHoyMinutos: 0 }`.
  - **Errores:**
    - `400 Bad Request`: Menos de 2 personas o duración no permitida.
    - `403 Forbidden`: Usuario bloqueado por 3 faltas.
    - `422 Unprocessable Entity`: Cuota insuficiente (desvía a Pantalla 15).
    - `409 Conflict`: Cubículo ocupado concurrentemente por otro usuario (desvía a Pantalla 16).
- `GET /api/v1/reservas/activa`
  - **Propósito:** Pantallas 05, 08. Obtener la reserva activa corriente del usuario (si existe).
  - **Inputs:** Token Bearer.
  - **Outputs:** `{ reserva: Reserva, segundosRestantesTolerancia: Integer, integrantesRegistrados: Integer, tiempoUsadoMinutos: Integer, tiempoRecuperableMinutos: Integer }`.
- `DELETE /api/v1/reservas/{id}/cancelar`
  - **Propósito:** Pantalla 05. Cancelación voluntaria de la reserva antes de realizar check-in.
  - **Inputs:** Path param `id`, Body opcional `{ motivo: string }`.
  - **Outputs:** `{ mensaje: "Reserva cancelada con éxito", cuotaReintegradaMinutos: 120, saldoHoyMinutos: 120, cubiculoLiberado: true }`.
- `POST /api/v1/reservas/{id}/check-in-qr`
  - **Propósito:** Pantalla 06. Ejecutar check-in físico mediante token escaneado de QR.
  - **Inputs:** Path param `id`, Body: `{ qrToken: String, timestampLectura: DateTime }`.
  - **Outputs:** `{ estado: "EN_USO", horaCheckInReal: "15:04:12", codigoGrupo: "4827", mensaje: "Check-in confirmado a tiempo" }`.
  - **Errores:**
    - `400 Bad Request`: QR de otro cubículo (desvía a Pantalla 17).
    - `410 Gone`: Tolerancia de 10 min vencida (reserva ya anulada -> Pantalla 18).
- `POST /api/v1/reservas/{id}/check-in-codigo-puerta`
  - **Propósito:** Pantallas 06, 17. Check-in alternativo manual escribiendo el código de puerta.
  - **Inputs:** Path param `id`, Body: `{ codigoPuerta: "CIA2-C04" }`.
  - **Outputs:** `{ estado: "EN_USO", horaCheckInReal: "15:04:12", codigoGrupo: "4827" }`.
  - **Errores:** `400 Bad Request` si el código no coincide con el cubículo de la reserva.
- `POST /api/v1/reservas/{id}/pre-liberar-calculo`
  - **Propósito:** Pantalla 09. Obtener el cálculo previo exacto de minutos no usados a devolver antes de confirmar liberación.
  - **Inputs:** Path param `id`.
  - **Outputs:** `{ horaLiberacionProyectada: "15:40:00", tiempoUsadoMinutos: 40, minutosADevolver: 80, textoHumano: "+1 h 20 min devueltos a tu cuota" }`.
- `POST /api/v1/reservas/{id}/liberar`
  - **Propósito:** Pantallas 09, 10. Confirmación de liberación anticipada por parte de la titular.
  - **Inputs:** Path param `id`.
  - **Outputs:** `{ estado: "LIBERADA", horaLiberacionReal: "15:40:00", minutosUsados: 40, minutosDevueltos: 80, nuevoSaldoHoyMinutos: 80, nuevoSaldoSemanaMinutos: 320 }`.
  - **Errores:** `403 Forbidden` si quien ejecuta no es la titular que puso su cuota (desvía a Pantalla 19).
- `GET /api/v1/reservas/historial`
  - **Propósito:** Pantalla 11. Obtener la lista paginada de reservas pasadas del estudiante.
  - **Inputs:** Query params: `page: Integer`, `limit: Integer`.
  - **Outputs:** `{ total: Integer, reservas: [ { id, fecha, cubiculo: "Cubículo 4 · CIA Piso 2", bloque: "15:00 a 17:00", estado: "Liberada", minutosDevueltos: 80, liberadaHora: "15:40" } ] }`
- `GET /api/v1/reservas/{id}/detalle-devolucion`
  - **Propósito:** Pantalla 12. Obtener la auditoría cronológica completa de liquidación de horas de una reserva liberada.
  - **Inputs:** Path param `id`.
  - **Outputs:** `{ reservaId, cubiculoPuerta: "CIA2-C04", horaInicio: "15:00", horaCheckIn: "15:04", horaLiberacion: "15:40", tiempoUsado: "40 min", cuotaDevuelta: "+1 h 20 min", revisionMantenimiento: { registrada: true, horario: "15:52 a 15:55", sinCargo: true } }`

#### 4. Entidad: `ReservaIntegrante` (Acompañantes)
- `POST /api/v1/grupos/unirme`
  - **Propósito:** Pantalla 13. Validar código PIN de 4 dígitos y unir al estudiante como acompañante.
  - **Inputs:** Body: `{ codigoGrupo: "4827" }`.
  - **Outputs:** `{ reservaId: UUID, cubiculoNumero: "4", puerta: "CIA2-C04", horaInicio: "15:00", horaFin: "17:00", rol: "ACOMPANANTE", cuotaPersonalDescontada: 0, integrantesActuales: 2, aforoMaximo: 4 }`.
  - **Errores:**
    - `404 Not Found`: Código no coincide con ninguna reserva activa en uso.
    - `409 Conflict`: Cubículo ya alcanzó el aforo máximo de 4 integrantes.

#### 5. Entidad: `Notificacion`
- `POST /api/v1/reservas/{id}/notificar-responsable`
  - **Propósito:** Pantalla 19. Despachar un aviso a la responsable para solicitar que libere el cubículo.
  - **Inputs:** Path param `id`, Body: `{ tipo: "SOLICITUD_LIBERACION", mensaje: "Un integrante solicita liberar el cubículo" }`.
  - **Outputs:** `{ exito: true, mensaje: "Aviso enviado a la responsable", timestamp: DateTime }`.

#### 6. Entidad: `Worker / Tareas Programadas en Background (Cron Jobs)`
- `JOB /cron/verificar-tolerancia-checkin`
  - **Frecuencia:** Cada 30 o 60 segundos.
  - **Lógica:**
    - Buscar todas las reservas en estado `CONFIRMADA` cuyo `toleranciaLimiteCheckIn < NOW()`.
    - Transicionar cada reserva a `ANULADA_INASISTENCIA`.
    - Actualizar el `Cubiculo` a estado `libre`.
    - Reintegrar los minutos de cuota reservados al titular (`TransaccionCuota` tipo `REINTEGRO_ANULACION`).
    - Registrar una nueva `Falta` para el titular en el ciclo académico.
    - Si el titular suma su 3ra falta en el ciclo, cambiar su `estadoSancion` a `BLOQUEADO_TEMPORAL` y fijar `finBloqueoSancion = NOW() + 7 días`.
    - Emitir notificación push/email al estudiante informando la anulación y la falta.
- `JOB /cron/reinicio-cuotas-diarias`
  - **Frecuencia:** Todos los días a las 00:00:00.
  - **Lógica:** Poner `minutosUsadosHoy = 0` para todos los usuarios.
- `JOB /cron/reinicio-cuotas-semanales`
  - **Frecuencia:** Todos los lunes a las 00:00:00.
  - **Lógica:** Poner `minutosUsadosSemana = 0` para todos los usuarios.
- `JOB /cron/desbloqueo-sanciones-expiradas`
  - **Frecuencia:** Cada hora.
  - **Lógica:** Buscar usuarios en `BLOQUEADO_TEMPORAL` con `finBloqueoSancion <= NOW()`, restaurar a `ACTIVO` y limpiar `finBloqueoSancion`.

---

### BUSINESS_RULES (Restricciones, Validaciones y Políticas)

#### BR-01: Política de Cuota de Uso (Diaria y Semanal)
1. **Límite Diario:** Cada estudiante dispone de un máximo de 2 horas (120 minutos) de reserva de cubículo por día calendario.
2. **Límite Semanal:** Cada estudiante dispone de un máximo de 6 horas (360 minutos) de reserva de cubículo por semana académica (de lunes a domingo).
3. **No Sobregiro:** Ninguna reserva puede ser confirmada si su duración excede el saldo remanente diario o semanal del estudiante responsable.
4. **Reserva por Bloques:** Los bloques permitidos son de 1 hora (60 min) o 2 horas (120 min).

#### BR-02: Regla de Check-in y Tolerancia Estricta de 10 Minutos
1. **Ventana de Check-in:** El estudiante responsable debe registrar su llegada presencial entre la hora exacta de inicio del bloque (ej. 15:00) y como máximo 10 minutos después (ej. 15:10).
2. **Métodos Válidos de Check-in:**
   - Escaneo exitoso del código QR adhesivo en la puerta del cubículo asignado.
   - Digitación manual del código de puerta físico (ej. `CIA2-C04`) en la aplicación.
3. **Validación de Identidad de Ambiente:** Si el código QR escaneado pertenece a otro cubículo (ej. Cubículo 6 en lugar del 4), el sistema rechaza el check-in, alerta al usuario sobre la puerta correcta y mantiene el reloj de tolerancia corriendo.
4. **Consecuencia por Inasistencia (No Check-in a las 15:10):**
   - La reserva pasa de forma irreversible a estado `ANULADA_INASISTENCIA`.
   - El cubículo queda liberado de inmediato en el sistema para que otro grupo pueda reservarlo.
   - **La cuota diaria y semanal NO se descuenta** (se reincorpora al 100% el tiempo retenido).
   - **Se registra 1 falta disciplinaria** a la cuenta del titular.

#### BR-03: Política Disciplinaria de Faltas y Bloqueos
1. **Acumulación de Faltas:** Se genera 1 falta por cada reserva anulada por vencimiento de tolerancia de check-in.
2. **Límite por Ciclo:** El límite de faltas toleradas en un ciclo académico es de 2.
3. **Sanción Automática:** Al incurrir en la 3ra falta dentro del mismo ciclo académico:
   - El usuario pasa automáticamente a estado `BLOQUEADO_TEMPORAL`.
   - Se suspende la facultad de crear nuevas reservas durante **7 días calendario continuos**.
   - No se cancelan reservas donde el usuario actúe como mero acompañante.

#### BR-04: Exclusividad y Derechos de la Responsable (Ownership)
1. **Titular Único de Cuota:** Solo la persona responsable que crea la reserva compromete sus horas de cuota institucional.
2. **Acompañantes Protegidos:** Los estudiantes que se unen a la reserva mediante el código de grupo no consumen su cuota personal diaria ni semanal.
3. **Potestad de Cancelación y Liberación:**
   - La cancelación previa (antes de check-in) y la liberación anticipada (durante el uso) son **facultades exclusivas de la responsable**.
   - Si un acompañante intenta liberar el cubículo, el backend debe responder con `403 Forbidden` y en la UI se presenta la pantalla pedagógica 19, ofreciendo la opción de enviar una notificación interna a la titular.

#### BR-05: Incentivo de Devolución Inmediata de Cuota por Salida Anticipada
1. **Cálculo al Minuto:** Si la responsable libera el cubículo antes de la `horaFinProgramada`:
   $$\text{Minutos Recuperados} = \text{horaFinProgramada} - \text{horaLiberacionReal}$$
2. **Acreditación Automática:** Los minutos recuperados se abonan inmediatamente a la bolsa de cuota disponible de hoy y de la semana del estudiante.
3. **Sin Penalización:** La liberación anticipada nunca computa falta ni sanción.
4. **Disponibilidad Inmediata:** El cubículo liberado pasa de inmediato a estado `libre` para disponibilidad general del campus.

#### BR-06: Concurrencia y Aforo de Grupos
1. **Prevención de Colisiones (Double-Booking):** La confirmación de reserva debe utilizar transacciones con aislamiento serializable o bloqueo pesimista (`SELECT FOR UPDATE`) sobre el cubículo para el bloque horario. En caso de colisión:
   - La primera transacción confirmada adquiere el cubículo.
   - La transacción perdedora recibe `409 Conflict` (Pantalla 16) sin debitar cuota y el backend devuelve sugerencias de cubículos libres adyacentes en el mismo piso/edificio.
2. **Aforo Mínimo y Máximo:**
   - Mínimo para reservar: 2 personas.
   - Máximo por cubículo: 4 personas.
   - El código de grupo de 4 dígitos deja de admitir integrantes una vez alcanzado el aforo máximo de 4 personas registradas.

---

### AUTH (Requerimientos de Autenticación, Autorización y Seguridad)

#### 1. Proveedor de Identidad Institucional
- La aplicación se integra con el servicio central de autenticación de la PUCP (OAuth 2.0 / OpenID Connect con Azure AD o Google Workspace institucional `@pucp.edu.pe`).
- Cada petición a la API del backend debe incluir un token JWT estándar en el encabezado:
  `Authorization: Bearer <jwt_token>`
- Claims mínimos obligatorios en el JWT:
  - `sub`: Identificador único de usuario (UUID).
  - `email`: Correo institucional (`mrosass@pucp.edu.pe`).
  - `codigo`: Código PUCP de 8 dígitos.
  - `roles`: `["ESTUDIANTE"]` o `["ADMIN"]`.
  - `exp`: Tiempo de expiración de sesión.

#### 2. Matriz de Control de Acceso (RBAC y ABAC)

| Endpoint / Operación | Autenticación Requerida | Regla de Autorización / Ownership |
| :--- | :--- | :--- |
| `GET /api/v1/zonas/disponibilidad` | Sí (Bearer Token) | Cualquier alumno activo con correo PUCP. |
| `GET /api/v1/edificios/.../plano` | Sí (Bearer Token) | Cualquier alumno activo con correo PUCP. |
| `POST /api/v1/reservas` | Sí (Bearer Token) | Alumno en estado `ACTIVO` (no suspendido) y con saldo de cuota suficiente para el bloque. |
| `GET /api/v1/reservas/activa` | Sí (Bearer Token) | Alumno autenticado (retorna reserva si es titular o acompañante). |
| `DELETE /api/v1/reservas/{id}/cancelar` | Sí (Bearer Token) | **Solo la Responsable:** `reserva.responsableUsuarioId == token.sub`. |
| `POST /api/v1/reservas/{id}/check-in-qr` | Sí (Bearer Token) | **Solo la Responsable:** `reserva.responsableUsuarioId == token.sub`. |
| `POST /api/v1/reservas/{id}/check-in-codigo-puerta` | Sí (Bearer Token) | **Solo la Responsable:** `reserva.responsableUsuarioId == token.sub`. |
| `POST /api/v1/reservas/{id}/liberar` | Sí (Bearer Token) | **Solo la Responsable:** `reserva.responsableUsuarioId == token.sub`. (Acompañantes reciben 403 Forbidden). |
| `POST /api/v1/grupos/unirme` | Sí (Bearer Token) | Cualquier alumno activo con correo PUCP que no sea el titular de la misma reserva. |
| `POST /api/v1/reservas/{id}/notificar-responsable` | Sí (Bearer Token) | Alumno registrado como acompañante en `ReservaIntegrante` de dicha reserva. |
| `GET /api/v1/usuarios/me/cuota` | Sí (Bearer Token) | Acceso restringido al propio usuario (`token.sub`). |
| `GET /api/v1/reservas/historial` | Sí (Bearer Token) | Acceso restringido al historial propio del usuario (`token.sub`). |

#### 3. Seguridad en Códigos QR y Prevención de Fraude
- **Firma Criptográfica del QR:** Los códigos QR impresos en las puertas no deben contener texto plano predecible. Deben codificar una estructura firmada con clave simétrica institucional:
  `HMAC_SHA256(cubiculoId + secretKey)`
- **Validación de Geocerca (Opcional por Heurística de Seguridad):** El dispositivo móvil puede enviar coordenadas GPS o verificación de estar conectado a la red Wi-Fi del campus (`PUCP-Estudiantes`) al momento de hacer check-in para evitar escaneos remotos mediante fotografías reenviadas.

---

## 4. DIAGRAMAS ARQUITECTÓNICOS DEL SISTEMA

### Diagrama Entidad-Relación (Mermaid ER)

```mermaid
erDiagram
    USUARIO ||--o{ RESERVA : "crea como responsable"
    USUARIO ||--o{ RESERVA_INTEGRANTE : "participa como miembro"
    USUARIO ||--|| CUOTA_USUARIO : "posee saldo"
    USUARIO ||--o{ FALTA : "acumula"
    USUARIO ||--o{ TRANSACCION_CUOTA : "registra movimientos"
    USUARIO ||--o{ NOTIFICACION : "envía/recibe"

    EDIFICIO ||--|{ PISO : "contiene"
    PISO ||--|{ CUBICULO : "alberga"

    CUBICULO ||--o{ RESERVA : "es asignado en"
    CUBICULO ||--o{ MANTENIMIENTO_CUBICULO : "experimenta"

    RESERVA ||--|{ RESERVA_INTEGRANTE : "agrupa a"
    RESERVA ||--o{ TRANSACCION_CUOTA : "origina débito/crédito"
    RESERVA ||--o| FALTA : "genera por inasistencia"
    RESERVA ||--o{ NOTIFICACION : "es contexto de"

    USUARIO {
        uuid id PK
        string codigoPucp UK
        string correoPucp UK
        string nombres
        string apellidos
        enum estadoSancion
        datetime finBloqueoSancion
        string cicloAcademicoActual
    }

    CUOTA_USUARIO {
        uuid id PK
        uuid usuarioId FK
        int cuotaDiariaMaxMinutos
        int cuotaSemanalMaxMinutos
        int minutosUsadosHoy
        int minutosUsadosSemana
        date fechaUltimoReinicioDiario
        date fechaUltimoReinicioSemanal
    }

    FALTA {
        uuid id PK
        uuid usuarioId FK
        uuid reservaId FK
        int numeroFaltaEnCiclo
        enum motivo
        datetime fechaHoraRegistro
        boolean aplicoBloqueo
    }

    CUBICULO {
        uuid id PK
        uuid pisoId FK
        string numero
        string codigoPuerta UK
        int capacidadMaxima
        int capacidadMinima
        string equipamiento
        enum estadoOperativo
        string qrTokenHash
    }

    RESERVA {
        uuid id PK
        uuid cubiculoId FK
        uuid responsableUsuarioId FK
        date fecha
        datetime horaInicioProgramada
        datetime horaFinProgramada
        datetime toleranciaLimiteCheckIn
        datetime horaCheckInReal
        datetime horaLiberacionReal
        int minutosReservadosOriginal
        int minutosEfectivamenteUsados
        int minutosReintegradosCuota
        string codigoGrupo
        enum estado
    }

    RESERVA_INTEGRANTE {
        uuid id PK
        uuid reservaId FK
        uuid usuarioId FK
        enum rol
        enum estadoCheckIn
        datetime horaRegistroCheckIn
    }

    TRANSACCION_CUOTA {
        uuid id PK
        uuid usuarioId FK
        uuid reservaId FK
        enum tipoOperacion
        int minutosAfectados
        int saldoDiarioResultanteMinutos
        int saldoSemanalResultanteMinutos
        datetime createdAt
    }
```

---

### Diagrama de Máquina de Estados de la Reserva (State Diagram)

```mermaid
stateDiagram-v2
    [*] --> CONFIRMADA : Usuario confirma reserva (Screen 03 -> 04)\n[Se retiene cuota de 1h o 2h]

    CONFIRMADA --> CANCELADA_USUARIO : Usuario cancela voluntariamente (Screen 05)\n[100% de cuota reintegrada. Sin falta]
    CONFIRMADA --> ANULADA_INASISTENCIA : Expiran 10 min de tolerancia sin check-in (Screen 18)\n[Cuota devuelta al 100%. Suma 1 falta disciplinaria]
    CONFIRMADA --> EN_USO : Check-in exitoso con QR o código de puerta (Screen 06 -> 07)\n[Entre 15:00 y 15:10. Detiene timer]

    EN_USO --> LIBERADA : Responsable libera anticipadamente (Screen 08 -> 09 -> 10)\n[Horas restantes devueltas inmediatamente a la cuota]
    EN_USO --> FINALIZADA_HORA : Cumplimiento total del horario pactado (ej. 17:00)\n[Consumo del 100% de las horas pactadas]

    CANCELADA_USUARIO --> [*]
    ANULADA_INASISTENCIA --> [*]
    LIBERADA --> [*]
    FINALIZADA_HORA --> [*]
```

---

## 5. CONCLUSIÓN Y RECOMENDACIONES DE IMPLEMENTACIÓN

1. **Persistencia Transaccional con ACID:** Debido a la naturaleza en tiempo real de los cubículos y la sensibilidad de las cuotas de los estudiantes, el backend debe implementar transacciones estrictas con bloqueos pesimistas o mecanismos de reserva temporal con TTL (Time-To-Live en Redis) durante el proceso de confirmación de reserva (Pantallas 02 a 04).
2. **Workers de Fondo de Alta Confiabilidad:** El vencimiento de la tolerancia de 10 minutos debe ser ejecutado por un motor de eventos programados (ej. BullMQ en Node.js, Celery en Python o Spring Scheduled) para garantizar que a las 15:10:00 exactas la anulación, la liberación del espacio y la sanción de falta se procesen sin depender de que el usuario tenga la app abierta.
3. **WebSockets o Server-Sent Events (SSE):** Se recomienda encarecidamente dotar a las pantallas 02 (plano interactivo), 05 (cuenta regresiva compartida) y 07/08 (llegada de compañeros con el código 4827) de canales en tiempo real para que la UI se actualice automáticamente cuando un compañero ingrese el código o cuando un cubículo sea liberado por otro grupo.
4. **Idempotencia en APIs de Cobro y Devolución:** Todos los endpoints de débito (`POST /api/v1/reservas`) y reintegro (`POST /api/v1/reservas/{id}/liberar`) deben aceptar un encabezado `Idempotency-Key` para evitar transacciones duplicadas por inestabilidad en la red móvil del campus.
