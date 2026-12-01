const { getDb, nextId } = require('../data/store');
const AppError = require('../utils/AppError');
const chance = require('./chanceService');
const baloto = require('./balotoService');
const { minutosCierreVentas } = require('../config');
const { minutosEntre } = require('../utils/fechas');

const TIPOS = ['CHANCE', 'BALOTO'];

function listar({ tipo, estado } = {}) {
  return getDb().sorteos.filter((s) => (!tipo || s.tipo === tipo) && (!estado || s.estado === estado));
}

function obtener(id) {
  const sorteo = getDb().sorteos.find((s) => s.id === Number(id));
  if (!sorteo) throw new AppError('Sorteo no encontrado', 404);
  return sorteo;
}

/**
 * Crea un sorteo nuevo en estado ABIERTO (solo ADMIN).
 *
 * @traceability REQ-HU-002 (Historia de Usuario: Gestión de Sorteos)
 * @param {Object} datos
 * @param {'CHANCE'|'BALOTO'} datos.tipo - Tipo de sorteo.
 * @param {string} datos.nombre - Nombre visible (ej. "Lotería de Bogotá").
 * @param {string} datos.fecha - Fecha/hora ISO 8601 futura en que se juega.
 * @param {number} [datos.acumulado=0] - Pozo acumulado; solo se usa en BALOTO.
 * @returns {Object} Sorteo creado.
 * @throws {AppError} 400 si el tipo, nombre o fecha son inválidos o la fecha no es futura.
 */
function crear({ tipo, nombre, fecha, acumulado = 0 }) {
  if (!TIPOS.includes(tipo)) throw new AppError('Tipo de sorteo inválido');
  if (!nombre) throw new AppError('El nombre es obligatorio');
  if (!fecha || Number.isNaN(Date.parse(fecha))) throw new AppError('Fecha inválida');
  if (new Date(fecha) <= new Date()) throw new AppError('La fecha del sorteo debe ser futura');

  const sorteo = {
    id: nextId('sorteos'),
    tipo,
    nombre,
    fecha: new Date(fecha).toISOString(),
    estado: 'ABIERTO',
    resultado: null,
    acumulado: tipo === 'BALOTO' ? acumulado : 0,
  };
  getDb().sorteos.push(sorteo);
  return sorteo;
}

function verificarVentaPermitida(sorteo, tipoEsperado) {
  if (sorteo.tipo !== tipoEsperado) throw new AppError(`El sorteo no es de tipo ${tipoEsperado}`);
  if (sorteo.estado !== 'ABIERTO') throw new AppError('El sorteo no está abierto para ventas', 409);
  if (minutosEntre(new Date(), sorteo.fecha) < minutosCierreVentas) {
    throw new AppError('Las ventas para este sorteo ya cerraron', 409);
  }
}

/**
 * Registra el resultado oficial de un sorteo y liquida todos los tiquetes ACTIVOS asociados.
 *
 * Para CHANCE el resultado es un número de 4 dígitos (string); para BALOTO es un objeto
 * { numeros: number[5], superbalota: number }. Tras guardarlo, el sorteo pasa a JUGADO y se
 * calcula el premio de cada apuesta/jugada y el total de cada tiquete.
 *
 * @traceability REQ-HU-006 (Historia de Usuario: Registro de Resultados y Liquidación de Premios)
 * @param {number|string} id - Id del sorteo.
 * @param {string|{numeros: number[], superbalota: number}} resultado - Resultado oficial.
 * @returns {Object} Sorteo actualizado (estado JUGADO, con `resultado` y `jugadoEn`).
 * @throws {AppError} 400 si el resultado es inválido, 404 si no existe, 409 si ya tiene resultado.
 */
function registrarResultado(id, resultado) {
  const sorteo = obtener(id);
  if (sorteo.estado === 'JUGADO') throw new AppError('El sorteo ya tiene resultado', 409);

  sorteo.resultado = sorteo.tipo === 'CHANCE'
    ? chance.validarResultado(resultado)
    : baloto.validarJugada(resultado);
  sorteo.estado = 'JUGADO';
  sorteo.jugadoEn = new Date().toISOString();

  getDb().tickets
    .filter((t) => t.sorteoId === sorteo.id && t.estado === 'ACTIVO')
    .forEach((t) => liquidarTicket(t, sorteo));

  return sorteo;
}

function liquidarTicket(ticket, sorteo) {
  if (sorteo.tipo === 'CHANCE') {
    ticket.apuestas.forEach((a) => { a.premio = chance.calcularPremio(a, sorteo.resultado); });
    ticket.premio = ticket.apuestas.reduce((s, a) => s + a.premio, 0);
  } else {
    ticket.jugadas.forEach((j) => { j.premio = baloto.calcularPremio(j, sorteo.resultado, sorteo.acumulado); });
    ticket.premio = ticket.jugadas.reduce((s, j) => s + j.premio, 0);
  }
}

module.exports = { listar, obtener, crear, registrarResultado, verificarVentaPermitida };
