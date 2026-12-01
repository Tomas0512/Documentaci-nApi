const crypto = require('crypto');
const { getDb, nextId } = require('../data/store');
const AppError = require('../utils/AppError');
const chance = require('./chanceService');
const baloto = require('./balotoService');
const sorteos = require('./sorteoService');
const { valorBaloto, minutosAnulacion, diasCaducidadPremio } = require('../config');
const { minutosEntre, diasEntre } = require('../utils/fechas');

function generarCodigo(tipo) {
  const prefijo = tipo === 'CHANCE' ? 'CH' : 'BL';
  return `${prefijo}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function guardar(ticket) {
  getDb().tickets.push(ticket);
  return ticket;
}

/**
 * Vende un tiquete de chance con entre 1 y 5 apuestas.
 *
 * Valida que el sorteo sea de tipo CHANCE, esté ABIERTO y que falten al menos
 * MINUTOS_CIERRE_VENTAS minutos para jugarse. El total es la suma de los valores apostados.
 *
 * @traceability REQ-HU-003 (Historia de Usuario: Venta de Tiquetes de Chance)
 * @param {{id: number}} vendedor - Usuario autenticado que registra la venta.
 * @param {Object} datos
 * @param {number} datos.sorteoId - Id del sorteo de chance.
 * @param {Array<{numero: string, modalidad?: 'DIRECTO'|'COMBINADO', valor: number}>} datos.apuestas - De 1 a 5 apuestas.
 * @param {string} [datos.cliente] - Nombre opcional del cliente.
 * @returns {Object} Tiquete creado (estado ACTIVO, código con prefijo "CH-").
 * @throws {AppError} 400 si las apuestas son inválidas, 404 si el sorteo no existe, 409 si las ventas están cerradas.
 */
function venderChance(vendedor, { sorteoId, apuestas, cliente }) {
  const sorteo = sorteos.obtener(sorteoId);
  sorteos.verificarVentaPermitida(sorteo, 'CHANCE');

  if (!Array.isArray(apuestas) || apuestas.length === 0 || apuestas.length > 5) {
    throw new AppError('Un tiquete de chance debe tener entre 1 y 5 apuestas');
  }
  const validas = apuestas.map(chance.validarApuesta);

  return guardar({
    id: nextId('tickets'),
    codigo: generarCodigo('CHANCE'),
    tipo: 'CHANCE',
    sorteoId: sorteo.id,
    vendedorId: vendedor.id,
    cliente: cliente || null,
    apuestas: validas,
    total: validas.reduce((s, a) => s + a.valor, 0),
    estado: 'ACTIVO',
    premio: null,
    creadoEn: new Date().toISOString(),
  });
}

/**
 * Vende un tiquete de Baloto con entre 1 y 10 jugadas.
 *
 * Cada jugada puede ser manual (5 números + superbalota) o aleatoria ({ aleatoria: true }).
 * El total es el número de jugadas multiplicado por VALOR_BALOTO.
 *
 * @traceability REQ-HU-004 (Historia de Usuario: Venta de Tiquetes de Baloto)
 * @param {{id: number}} vendedor - Usuario autenticado que registra la venta.
 * @param {Object} datos
 * @param {number} datos.sorteoId - Id del sorteo de Baloto.
 * @param {Array<{numeros?: number[], superbalota?: number, aleatoria?: boolean}>} datos.jugadas - De 1 a 10 jugadas.
 * @param {string} [datos.cliente] - Nombre opcional del cliente.
 * @returns {Object} Tiquete creado (estado ACTIVO, código con prefijo "BL-").
 * @throws {AppError} 400 si las jugadas son inválidas, 404 si el sorteo no existe, 409 si las ventas están cerradas.
 */
function venderBaloto(vendedor, { sorteoId, jugadas, cliente }) {
  const sorteo = sorteos.obtener(sorteoId);
  sorteos.verificarVentaPermitida(sorteo, 'BALOTO');

  if (!Array.isArray(jugadas) || jugadas.length === 0 || jugadas.length > 10) {
    throw new AppError('Un tiquete de Baloto debe tener entre 1 y 10 jugadas');
  }
  const validas = jugadas.map(baloto.validarJugada);

  return guardar({
    id: nextId('tickets'),
    codigo: generarCodigo('BALOTO'),
    tipo: 'BALOTO',
    sorteoId: sorteo.id,
    vendedorId: vendedor.id,
    cliente: cliente || null,
    jugadas: validas,
    total: validas.length * valorBaloto,
    estado: 'ACTIVO',
    premio: null,
    creadoEn: new Date().toISOString(),
  });
}

function buscar(codigo) {
  const ticket = getDb().tickets.find((t) => t.codigo === codigo);
  if (!ticket) throw new AppError('Tiquete no encontrado', 404);
  return ticket;
}

function listar(usuario, { fecha, estado } = {}) {
  return getDb().tickets.filter((t) =>
    (usuario.rol === 'ADMIN' || t.vendedorId === usuario.id) &&
    (!estado || t.estado === estado) &&
    (!fecha || t.creadoEn.startsWith(fecha)));
}

function consultar(codigo) {
  const ticket = buscar(codigo);
  const sorteo = sorteos.obtener(ticket.sorteoId);
  return {
    ...ticket,
    sorteo: { id: sorteo.id, nombre: sorteo.nombre, fecha: sorteo.fecha, estado: sorteo.estado, resultado: sorteo.resultado },
    ganador: sorteo.estado === 'JUGADO' ? ticket.premio > 0 : null,
  };
}

/**
 * Anula un tiquete activo cuyo sorteo aún no se ha jugado.
 *
 * Un VENDEDOR solo puede anular sus propios tiquetes y dentro de MINUTOS_ANULACION
 * minutos desde la venta; el ADMIN no tiene esa restricción de vendedor ni de tiempo.
 * Se guarda quién anuló, el motivo y la fecha para auditoría.
 *
 * @traceability REQ-HU-005 (Historia de Usuario: Anulación de Tiquetes)
 * @param {string} codigo - Código del tiquete (ej. "CH-1A2B3C4D").
 * @param {{id: number, rol: string}} usuario - Usuario que solicita la anulación.
 * @param {string} motivo - Motivo obligatorio de la anulación.
 * @returns {Object} Tiquete con estado ANULADO y el detalle en `anulacion`.
 * @throws {AppError} 400 sin motivo, 403 si es de otro vendedor, 404 si no existe,
 *         409 si no está activo, el sorteo ya se jugó o venció el plazo.
 */
function anular(codigo, usuario, motivo) {
  const ticket = buscar(codigo);

  if (usuario.rol !== 'ADMIN' && ticket.vendedorId !== usuario.id) {
    throw new AppError('No puede anular tiquetes de otro vendedor', 403);
  }
  if (ticket.estado !== 'ACTIVO') throw new AppError(`El tiquete está ${ticket.estado}`, 409);
  if (sorteos.obtener(ticket.sorteoId).estado === 'JUGADO') {
    throw new AppError('No se puede anular un tiquete de un sorteo jugado', 409);
  }
  if (usuario.rol !== 'ADMIN' && minutosEntre(ticket.creadoEn) > minutosAnulacion) {
    throw new AppError(`Solo se puede anular dentro de los ${minutosAnulacion} minutos siguientes a la venta`, 409);
  }
  if (!motivo) throw new AppError('Debe indicar el motivo de anulación');

  ticket.estado = 'ANULADO';
  ticket.anulacion = { usuarioId: usuario.id, motivo, fecha: new Date().toISOString() };
  return ticket;
}

/**
 * Paga el premio de un tiquete ganador y registra el pago en caja.
 *
 * Reglas: el sorteo debe estar JUGADO, el tiquete ACTIVO con premio mayor a cero y
 * no haber superado DIAS_CADUCIDAD_PREMIO días desde que se jugó. Si el premio caducó,
 * el tiquete pasa a CADUCADO. Tras pagar queda PAGADO, lo que impide pagos dobles.
 *
 * @traceability REQ-HU-007 (Historia de Usuario: Pago de Premios)
 * @param {string} codigo - Código del tiquete ganador.
 * @param {{id: number}} usuario - Vendedor que entrega el dinero (se descuenta de su caja).
 * @returns {{id: number, ticketId: number, codigo: string, usuarioId: number, valor: number, fecha: string}}
 *          Registro del pago.
 * @throws {AppError} 404 si no existe, 409 si no se puede pagar (sorteo no jugado, ya pagado, sin premio),
 *         410 si el premio está caducado.
 */
function pagarPremio(codigo, usuario) {
  const ticket = buscar(codigo);
  const sorteo = sorteos.obtener(ticket.sorteoId);

  if (sorteo.estado !== 'JUGADO') throw new AppError('El sorteo aún no se ha jugado', 409);
  if (ticket.estado === 'PAGADO') throw new AppError('El premio ya fue pagado', 409);
  if (ticket.estado !== 'ACTIVO') throw new AppError(`El tiquete está ${ticket.estado}`, 409);
  if (!ticket.premio) throw new AppError('El tiquete no tiene premio', 409);
  if (diasEntre(sorteo.jugadoEn) > diasCaducidadPremio) {
    ticket.estado = 'CADUCADO';
    throw new AppError('El premio está caducado', 410);
  }

  const pago = {
    id: nextId('pagos'),
    ticketId: ticket.id,
    codigo: ticket.codigo,
    usuarioId: usuario.id,
    valor: ticket.premio,
    fecha: new Date().toISOString(),
  };
  getDb().pagos.push(pago);
  ticket.estado = 'PAGADO';
  return pago;
}

module.exports = { venderChance, venderBaloto, consultar, listar, anular, pagarPremio };
