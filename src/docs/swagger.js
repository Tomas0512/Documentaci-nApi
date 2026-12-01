const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');
const { port } = require('../config');

/**
 * Especificación OpenAPI 3.0 de la API.
 * Las operaciones (paths) se generan leyendo las anotaciones `@openapi`
 * de los archivos en src/routes/; aquí solo se define la información general
 * y los componentes reutilizables (esquema de seguridad y modelos).
 */
const opciones = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Puesto de Chance API',
      version: '1.0.0',
      description:
        'API REST para la operación de un puesto de chance y Baloto: autenticación, sorteos, ' +
        'venta/anulación/pago de tiquetes y cierre de caja diario.\n\n' +
        'Para probar los endpoints protegidos: ejecute **POST /auth/login**, copie el `token` ' +
        'y péguelo en el botón **Authorize**.',
    },
    servers: [{ url: `http://localhost:${port}/api/v1`, description: 'Servidor local' }],
    tags: [
      { name: 'Autenticación', description: 'Inicio de sesión y perfil (REQ-HU-001)' },
      { name: 'Sorteos', description: 'Gestión de sorteos y resultados (REQ-HU-002, REQ-HU-006)' },
      { name: 'Tiquetes', description: 'Venta, consulta, anulación y pago (REQ-HU-003/004/005/007/008)' },
      { name: 'Caja', description: 'Resumen y cierre diario (REQ-HU-009)' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: { error: { type: 'string', example: 'Token requerido' } },
        },
        Usuario: {
          type: 'object',
          properties: {
            id: { type: 'integer', example: 2 },
            usuario: { type: 'string', example: 'vendedor1' },
            nombre: { type: 'string', example: 'Ana Pérez' },
            rol: { type: 'string', enum: ['ADMIN', 'VENDEDOR'] },
          },
        },
        Sorteo: {
          type: 'object',
          properties: {
            id: { type: 'integer', example: 1 },
            tipo: { type: 'string', enum: ['CHANCE', 'BALOTO'] },
            nombre: { type: 'string', example: 'Lotería de Bogotá' },
            fecha: { type: 'string', format: 'date-time' },
            estado: { type: 'string', enum: ['ABIERTO', 'JUGADO'] },
            resultado: {
              nullable: true,
              description: 'CHANCE: string de 4 dígitos. BALOTO: objeto con numeros y superbalota.',
              example: '1234',
            },
            acumulado: { type: 'integer', example: 0 },
          },
        },
        ApuestaChance: {
          type: 'object',
          required: ['numero', 'valor'],
          properties: {
            numero: { type: 'string', pattern: '^\\d{1,4}$', example: '1234' },
            modalidad: { type: 'string', enum: ['DIRECTO', 'COMBINADO'], default: 'DIRECTO' },
            valor: { type: 'integer', minimum: 500, maximum: 50000, multipleOf: 100, example: 2000 },
          },
        },
        JugadaBaloto: {
          type: 'object',
          description: 'Jugada manual (numeros + superbalota) o aleatoria ({ "aleatoria": true }).',
          properties: {
            numeros: { type: 'array', items: { type: 'integer', minimum: 1, maximum: 43 }, minItems: 5, maxItems: 5, example: [1, 2, 3, 4, 5] },
            superbalota: { type: 'integer', minimum: 1, maximum: 16, example: 6 },
            aleatoria: { type: 'boolean', example: false },
          },
        },
        Tiquete: {
          type: 'object',
          properties: {
            id: { type: 'integer', example: 1 },
            codigo: { type: 'string', example: 'CH-1A2B3C4D' },
            tipo: { type: 'string', enum: ['CHANCE', 'BALOTO'] },
            sorteoId: { type: 'integer', example: 1 },
            vendedorId: { type: 'integer', example: 2 },
            cliente: { type: 'string', nullable: true },
            apuestas: { type: 'array', items: { $ref: '#/components/schemas/ApuestaChance' } },
            jugadas: { type: 'array', items: { $ref: '#/components/schemas/JugadaBaloto' } },
            total: { type: 'integer', example: 3000 },
            estado: { type: 'string', enum: ['ACTIVO', 'ANULADO', 'PAGADO', 'CADUCADO'] },
            premio: { type: 'integer', nullable: true, example: null },
            creadoEn: { type: 'string', format: 'date-time' },
          },
        },
        Pago: {
          type: 'object',
          properties: {
            id: { type: 'integer', example: 1 },
            ticketId: { type: 'integer', example: 1 },
            codigo: { type: 'string', example: 'CH-1A2B3C4D' },
            usuarioId: { type: 'integer', example: 2 },
            valor: { type: 'integer', example: 4500000 },
            fecha: { type: 'string', format: 'date-time' },
          },
        },
        ResumenCaja: {
          type: 'object',
          properties: {
            vendedorId: { type: 'integer', example: 2 },
            fecha: { type: 'string', example: '2026-11-30' },
            tiquetesVendidos: { type: 'integer', example: 2 },
            tiquetesAnulados: { type: 'integer', example: 0 },
            ventasChance: { type: 'integer', example: 5000 },
            ventasBaloto: { type: 'integer', example: 5700 },
            totalVendido: { type: 'integer', example: 10700 },
            premiosPagados: { type: 'integer', example: 0 },
            totalPagado: { type: 'integer', example: 0 },
            saldoEsperado: { type: 'integer', example: 10700 },
            cerrada: { type: 'boolean', example: false },
          },
        },
      },
      responses: {
        NoAutenticado: {
          description: 'Token ausente, inválido o expirado',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
        },
        SinPermiso: {
          description: 'El rol del usuario no permite esta acción',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
        },
        Invalida: {
          description: 'Datos de entrada inválidos',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
        },
        NoEncontrado: {
          description: 'Recurso no encontrado',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
        },
        Conflicto: {
          description: 'La operación no es válida en el estado actual del recurso',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
        },
      },
    },
  },
  apis: [path.join(__dirname, '../routes/*.js')],
};

module.exports = swaggerJsdoc(opciones);
