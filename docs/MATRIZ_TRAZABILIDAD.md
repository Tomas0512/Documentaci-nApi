# Matriz de Trazabilidad de Requisitos (RTM)

**Proyecto:** Puesto de Chance API · **Versión:** 1.0.0 · **Fecha:** 30/11/2026

Este documento enlaza cada **Historia de Usuario (HU)** con el código que la implementa y la
prueba automatizada que la verifica. En el código, cada función crítica lleva la etiqueta
`@traceability REQ-HU-00X` para poder rastrear en ambos sentidos (HU → código y código → HU).

> Estado QA verificado con `npm test` → **5 suites, 20 pruebas, todas aprobadas**.

## 1. Historias de usuario

| ID | Historia de usuario | Criterio de aceptación principal |
|----|---------------------|----------------------------------|
| HU-001 | Como usuario del puesto, quiero iniciar sesión con usuario y contraseña para acceder de forma segura según mi rol. | Credenciales válidas devuelven un JWT; sin token o con credenciales erróneas se responde 401. |
| HU-002 | Como administrador, quiero crear y consultar sorteos para que los vendedores puedan vender apuestas. | Solo el ADMIN crea sorteos; la fecha debe ser futura y el sorteo nace ABIERTO. |
| HU-003 | Como vendedor, quiero vender tiquetes de chance para registrar las apuestas de los clientes. | 1 a 5 apuestas válidas por tiquete; no se vende con el sorteo cerrado; el ADMIN no puede vender. |
| HU-004 | Como vendedor, quiero vender tiquetes de Baloto (manuales o aleatorios) para ofrecer este juego. | 1 a 10 jugadas con 5 números distintos (1–43) y superbalota (1–16); total = jugadas × valor. |
| HU-005 | Como vendedor, quiero anular un tiquete vendido por error para corregir la venta. | Solo propios, dentro del plazo configurado y con motivo; el vendedor no anula tiquetes ajenos. |
| HU-006 | Como administrador, quiero registrar el resultado de un sorteo para que se liquiden los premios automáticamente. | Se calcula el premio de cada tiquete activo (chance directo/combinado y Baloto por aciertos). |
| HU-007 | Como vendedor, quiero pagar el premio de un tiquete ganador para entregar el dinero al cliente. | Solo si el sorteo se jugó, hay premio y no está pagado ni caducado; no admite pago doble. |
| HU-008 | Como vendedor, quiero consultar un tiquete por su código para informar al cliente si ganó. | Devuelve el tiquete con datos del sorteo y el indicador `ganador`. |
| HU-009 | Como vendedor, quiero ver el resumen de mi caja y cerrarla al final del día para cuadrar el efectivo. | El cierre clasifica CUADRADA/SOBRANTE/FALTANTE y solo se permite una vez por día. |

## 2. Matriz de trazabilidad

| ID HU | Descripción Requisito | Módulo / Controlador | Caso de Prueba | Estado QA |
|-------|-----------------------|----------------------|----------------|-----------|
| HU-001 | Inicio de sesión seguro | `authController.js` · `authService.login` · `middlewares/auth.js` | `test_login_exitoso`, `test_login_credenciales_invalidas`, `test_ruta_protegida_sin_token` | Aprobado |
| HU-002 | Gestión de sorteos | `sorteoController.js` · `sorteoService.crear / listar / obtener` | `test_admin_crea_sorteo` | Parcial (listar y obtener sin prueba) |
| HU-003 | Venta de tiquetes de chance | `ticketController.js` · `ticketService.venderChance` · `chanceService.validarApuesta` | `test_venta_chance`, `test_venta_sorteo_cerrado`, `test_admin_no_vende`, `test_validacion_apuesta_invalida` | Aprobado |
| HU-004 | Venta de tiquetes de Baloto | `ticketController.js` · `ticketService.venderBaloto` · `balotoService.validarJugada` | `test_venta_baloto`, `test_jugada_aleatoria_valida`, `test_jugada_numeros_repetidos` | Aprobado |
| HU-005 | Anulación de tiquetes | `ticketController.js` · `ticketService.anular` | `test_anulacion_ticket`, `test_anulacion_fuera_de_tiempo` | Aprobado |
| HU-006 | Registro de resultados y liquidación de premios | `sorteoController.js` · `sorteoService.registrarResultado` · `chanceService.calcularPremio` · `balotoService.calcularPremio` | `test_premio_directo_4_cifras`, `test_premio_directo_ultimas_cifras`, `test_premio_combinado_divide_por_permutaciones`, `test_premio_por_aciertos`, `test_resultado_y_pago_premio` | Aprobado |
| HU-007 | Pago de premios | `ticketController.js` · `ticketService.pagarPremio` | `test_resultado_y_pago_premio` | Parcial (caducidad del premio sin prueba) |
| HU-008 | Consulta de tiquetes | `ticketController.js` · `ticketService.consultar / listar` | `test_resultado_y_pago_premio` (consulta y campo `ganador`) | Parcial (`listar` sin prueba) |
| HU-009 | Resumen y cierre de caja | `cajaController.js` · `cajaService.resumen / cerrar` | `test_resumen_caja_diario`, `test_cierre_caja_con_faltante` | Aprobado |

## 3. Detalle por endpoint

| Endpoint | Rol requerido | HU | Funciones con `@traceability` |
|----------|---------------|----|-------------------------------|
| `POST /api/v1/auth/login` | Público | HU-001 | `authService.login` |
| `GET /api/v1/auth/perfil` | Autenticado | HU-001 | — |
| `GET /api/v1/sorteos` · `GET /api/v1/sorteos/:id` | Autenticado | HU-002 | — |
| `POST /api/v1/sorteos` | ADMIN | HU-002 | `sorteoService.crear` |
| `POST /api/v1/sorteos/:id/resultado` | ADMIN | HU-006 | `sorteoService.registrarResultado`, `chanceService.calcularPremio`, `balotoService.calcularPremio` |
| `POST /api/v1/tickets/chance` | VENDEDOR | HU-003 | `ticketService.venderChance` |
| `POST /api/v1/tickets/baloto` | VENDEDOR | HU-004 | `ticketService.venderBaloto` |
| `GET /api/v1/tickets` · `GET /api/v1/tickets/:codigo` | Autenticado | HU-008 | — |
| `POST /api/v1/tickets/:codigo/anular` | Autenticado (dueño o ADMIN) | HU-005 | `ticketService.anular` |
| `POST /api/v1/tickets/:codigo/pagar` | VENDEDOR | HU-007 | `ticketService.pagarPremio` |
| `GET /api/v1/caja/resumen` | Autenticado | HU-009 | — |
| `POST /api/v1/caja/cierre` | VENDEDOR | HU-009 | `cajaService.cerrar` |

## 4. Brechas detectadas y recomendaciones

La matriz permite ver qué parte de los requisitos aún no tiene prueba automatizada:

1. **HU-002:** agregar pruebas para `GET /sorteos` (filtros por tipo y estado) y `GET /sorteos/:id` (404).
2. **HU-007:** agregar una prueba de premio caducado (HTTP 410) manipulando `jugadoEn`.
3. **HU-008:** agregar una prueba de `GET /tickets` que verifique que un vendedor no ve tiquetes ajenos.

Al cerrar estas brechas, cambie el estado QA de "Parcial" a "Aprobado" y vuelva a ejecutar `npm test`.
