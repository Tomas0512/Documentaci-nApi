const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDb } = require('../data/store');
const { jwtSecret, jwtExpiresIn } = require('../config');
const AppError = require('../utils/AppError');

/**
 * Autentica a un usuario y emite un token JWT.
 *
 * Se responde con el mismo error para "usuario inexistente" y "clave incorrecta"
 * para no revelar qué usuarios existen en el sistema.
 *
 * @traceability REQ-HU-001 (Historia de Usuario: Inicio de Sesión Seguro)
 * @param {string} usuario - Nombre de usuario (ej. "vendedor1").
 * @param {string} password - Contraseña en texto plano; se compara contra el hash bcrypt.
 * @returns {{token: string, usuario: {id: number, usuario: string, nombre: string, rol: string}}}
 *          Token JWT firmado (id y rol en el payload) y perfil básico.
 * @throws {AppError} 400 si faltan datos, 401 si las credenciales son inválidas, 403 si el usuario está inactivo.
 */
function login(usuario, password) {
  if (!usuario || !password) throw new AppError('Usuario y contraseña son obligatorios');

  const encontrado = getDb().usuarios.find((u) => u.usuario === usuario);
  if (!encontrado || !bcrypt.compareSync(password, encontrado.password)) {
    throw new AppError('Credenciales inválidas', 401);
  }
  if (!encontrado.activo) throw new AppError('Usuario inactivo', 403);

  const token = jwt.sign({ id: encontrado.id, rol: encontrado.rol }, jwtSecret, { expiresIn: jwtExpiresIn });
  return { token, usuario: perfil(encontrado) };
}

function perfil(u) {
  return { id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol };
}

function buscarPorId(id) {
  return getDb().usuarios.find((u) => u.id === id);
}

module.exports = { login, perfil, buscarPorId };
