const { Router } = require('express');
const { autenticar, permitir } = require('../middlewares/auth');
const auth = require('../controllers/authController');
const sorteos = require('../controllers/sorteoController');
const tickets = require('../controllers/ticketController');
const caja = require('../controllers/cajaController');

const router = Router();

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags: [Autenticación]
 *     summary: Autenticar usuario
 *     description: Valida las credenciales y retorna un token JWT. @traceability REQ-HU-001
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [usuario, password]
 *             properties:
 *               usuario: { type: string, example: vendedor1 }
 *               password: { type: string, example: vende123 }
 *     responses:
 *       200:
 *         description: Token JWT y datos básicos del perfil
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 token: { type: string }
 *                 usuario: { $ref: '#/components/schemas/Usuario' }
 *       400: { $ref: '#/components/responses/Invalida' }
 *       401:
 *         description: Credenciales inválidas
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/auth/login', auth.login);

/**
 * @openapi
 * /auth/perfil:
 *   get:
 *     tags: [Autenticación]
 *     summary: Perfil del usuario autenticado
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Datos del usuario del token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Usuario' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 */
router.get('/auth/perfil', autenticar, auth.perfil);

/**
 * @openapi
 * /sorteos:
 *   get:
 *     tags: [Sorteos]
 *     summary: Listar sorteos
 *     description: Permite filtrar por tipo y estado. @traceability REQ-HU-002
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: tipo, schema: { type: string, enum: [CHANCE, BALOTO] } }
 *       - { in: query, name: estado, schema: { type: string, enum: [ABIERTO, JUGADO] } }
 *     responses:
 *       200:
 *         description: Lista de sorteos
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/Sorteo' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 */
router.get('/sorteos', autenticar, sorteos.listar);

/**
 * @openapi
 * /sorteos/{id}:
 *   get:
 *     tags: [Sorteos]
 *     summary: Obtener un sorteo por id
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer }, example: 1 }
 *     responses:
 *       200:
 *         description: Sorteo encontrado
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Sorteo' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
router.get('/sorteos/:id', autenticar, sorteos.obtener);

/**
 * @openapi
 * /sorteos:
 *   post:
 *     tags: [Sorteos]
 *     summary: Crear un sorteo (solo ADMIN)
 *     description: La fecha debe ser futura. El acumulado solo aplica a BALOTO. @traceability REQ-HU-002
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [tipo, nombre, fecha]
 *             properties:
 *               tipo: { type: string, enum: [CHANCE, BALOTO] }
 *               nombre: { type: string, example: Lotería del Valle }
 *               fecha: { type: string, format: date-time }
 *               acumulado: { type: integer, example: 0 }
 *     responses:
 *       201:
 *         description: Sorteo creado
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Sorteo' }
 *       400: { $ref: '#/components/responses/Invalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/SinPermiso' }
 */
router.post('/sorteos', autenticar, permitir('ADMIN'), sorteos.crear);

/**
 * @openapi
 * /sorteos/{id}/resultado:
 *   post:
 *     tags: [Sorteos]
 *     summary: Registrar el resultado y liquidar tiquetes (solo ADMIN)
 *     description: |
 *       CHANCE recibe un string de 4 dígitos; BALOTO recibe `{ numeros, superbalota }`.
 *       Al registrarlo se calcula el premio de todos los tiquetes activos. @traceability REQ-HU-006
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer }, example: 1 }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [resultado]
 *             properties:
 *               resultado:
 *                 description: '"1234" para CHANCE, u objeto con numeros y superbalota para BALOTO'
 *                 example: '1234'
 *     responses:
 *       200:
 *         description: Sorteo en estado JUGADO
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Sorteo' }
 *       400: { $ref: '#/components/responses/Invalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/SinPermiso' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
router.post('/sorteos/:id/resultado', autenticar, permitir('ADMIN'), sorteos.registrarResultado);

/**
 * @openapi
 * /tickets/chance:
 *   post:
 *     tags: [Tiquetes]
 *     summary: Vender un tiquete de chance (solo VENDEDOR)
 *     description: De 1 a 5 apuestas. Las ventas cierran antes del sorteo según MINUTOS_CIERRE_VENTAS. @traceability REQ-HU-003
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [sorteoId, apuestas]
 *             properties:
 *               sorteoId: { type: integer, example: 1 }
 *               cliente: { type: string, example: Carlos Ruiz }
 *               apuestas:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 5
 *                 items: { $ref: '#/components/schemas/ApuestaChance' }
 *     responses:
 *       201:
 *         description: Tiquete creado
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Tiquete' }
 *       400: { $ref: '#/components/responses/Invalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/SinPermiso' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
router.post('/tickets/chance', autenticar, permitir('VENDEDOR'), tickets.venderChance);

/**
 * @openapi
 * /tickets/baloto:
 *   post:
 *     tags: [Tiquetes]
 *     summary: Vender un tiquete de Baloto (solo VENDEDOR)
 *     description: De 1 a 10 jugadas, manuales o aleatorias. Cada jugada cuesta VALOR_BALOTO. @traceability REQ-HU-004
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [sorteoId, jugadas]
 *             properties:
 *               sorteoId: { type: integer, example: 3 }
 *               cliente: { type: string }
 *               jugadas:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 10
 *                 items: { $ref: '#/components/schemas/JugadaBaloto' }
 *     responses:
 *       201:
 *         description: Tiquete creado
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Tiquete' }
 *       400: { $ref: '#/components/responses/Invalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/SinPermiso' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
router.post('/tickets/baloto', autenticar, permitir('VENDEDOR'), tickets.venderBaloto);

/**
 * @openapi
 * /tickets:
 *   get:
 *     tags: [Tiquetes]
 *     summary: Listar tiquetes
 *     description: El VENDEDOR ve solo los suyos; el ADMIN ve todos. @traceability REQ-HU-008
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: estado, schema: { type: string, enum: [ACTIVO, ANULADO, PAGADO, CADUCADO] } }
 *       - { in: query, name: fecha, description: 'Día de venta (YYYY-MM-DD)', schema: { type: string }, example: '2026-11-30' }
 *     responses:
 *       200:
 *         description: Lista de tiquetes
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/Tiquete' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 */
router.get('/tickets', autenticar, tickets.listar);

/**
 * @openapi
 * /tickets/{codigo}:
 *   get:
 *     tags: [Tiquetes]
 *     summary: Consultar un tiquete por código
 *     description: Incluye datos del sorteo y el campo `ganador` (null mientras el sorteo no se juegue). @traceability REQ-HU-008
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: codigo, required: true, schema: { type: string }, example: CH-1A2B3C4D }
 *     responses:
 *       200:
 *         description: Tiquete con información del sorteo
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Tiquete' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
router.get('/tickets/:codigo', autenticar, tickets.consultar);

/**
 * @openapi
 * /tickets/{codigo}/anular:
 *   post:
 *     tags: [Tiquetes]
 *     summary: Anular un tiquete
 *     description: |
 *       El VENDEDOR solo anula sus tiquetes dentro de MINUTOS_ANULACION; el ADMIN no tiene ese límite.
 *       No se puede anular si el sorteo ya se jugó. @traceability REQ-HU-005
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: codigo, required: true, schema: { type: string }, example: CH-1A2B3C4D }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [motivo]
 *             properties:
 *               motivo: { type: string, example: Cliente cambió el número }
 *     responses:
 *       200:
 *         description: Tiquete anulado
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Tiquete' }
 *       400: { $ref: '#/components/responses/Invalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/SinPermiso' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
router.post('/tickets/:codigo/anular', autenticar, tickets.anular);

/**
 * @openapi
 * /tickets/{codigo}/pagar:
 *   post:
 *     tags: [Tiquetes]
 *     summary: Pagar el premio de un tiquete (solo VENDEDOR)
 *     description: Requiere sorteo JUGADO y tiquete ganador no pagado ni caducado. @traceability REQ-HU-007
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: codigo, required: true, schema: { type: string }, example: CH-1A2B3C4D }
 *     responses:
 *       200:
 *         description: Pago registrado
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Pago' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/SinPermiso' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 *       410:
 *         description: El premio está caducado
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/tickets/:codigo/pagar', autenticar, permitir('VENDEDOR'), tickets.pagar);

/**
 * @openapi
 * /caja/resumen:
 *   get:
 *     tags: [Caja]
 *     summary: Resumen de caja del día
 *     description: El ADMIN puede consultar a otro vendedor con `vendedorId`. @traceability REQ-HU-009
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: fecha, description: 'Día a consultar (YYYY-MM-DD); por defecto hoy', schema: { type: string } }
 *       - { in: query, name: vendedorId, description: 'Solo ADMIN', schema: { type: integer } }
 *     responses:
 *       200:
 *         description: Resumen de ventas, premios y saldo esperado
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ResumenCaja' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 */
router.get('/caja/resumen', autenticar, caja.resumen);

/**
 * @openapi
 * /caja/cierre:
 *   post:
 *     tags: [Caja]
 *     summary: Cerrar la caja del día (solo VENDEDOR)
 *     description: Compara el efectivo contado con el saldo esperado. Un solo cierre por día. @traceability REQ-HU-009
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [efectivoReportado]
 *             properties:
 *               efectivoReportado: { type: integer, minimum: 0, example: 10700 }
 *               fecha: { type: string, example: '2026-11-30' }
 *     responses:
 *       201:
 *         description: Cierre registrado (estado CUADRADA, SOBRANTE o FALTANTE)
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ResumenCaja'
 *                 - type: object
 *                   properties:
 *                     efectivoReportado: { type: integer }
 *                     diferencia: { type: integer }
 *                     estado: { type: string, enum: [CUADRADA, SOBRANTE, FALTANTE] }
 *       400: { $ref: '#/components/responses/Invalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/SinPermiso' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
router.post('/caja/cierre', autenticar, permitir('VENDEDOR'), caja.cerrar);

module.exports = router;
