# 🎟️ Puesto de Chance API

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)
![JWT](https://img.shields.io/badge/Auth-JWT-d63aff?logo=jsonwebtokens&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.0-6BA539?logo=openapiinitiative&logoColor=white)
![Tests](https://img.shields.io/badge/tests-20%20passing-brightgreen?logo=jest&logoColor=white)

API REST para la operación diaria de un **puesto de chance y Baloto**: autenticación por roles,
gestión de sorteos, venta / anulación / pago de tiquetes y cierre de caja diario.

Proyecto desarrollado para la guía de aprendizaje *Gestión de la Calidad del Software* —
Clase 9: Documentación Técnica y Trazabilidad de Requisitos (SENA · ADSO).

## 📑 Tabla de contenido

- [Características](#-características)
- [Arquitectura](#-arquitectura)
- [Prerrequisitos](#-prerrequisitos)
- [Instalación](#-instalación)
- [Variables de entorno](#-variables-de-entorno)
- [Uso](#-uso)
- [Documentación de la API](#-documentación-de-la-api)
- [Pruebas](#-pruebas)
- [Trazabilidad de requisitos](#-trazabilidad-de-requisitos)
- [Licencia](#-licencia)

## ✨ Características

- **Autenticación JWT** con dos roles: `ADMIN` y `VENDEDOR`.
- **Sorteos** de chance y Baloto, con registro de resultado y liquidación automática de premios.
- **Chance:** apuestas de 1 a 4 cifras, modalidades `DIRECTO` y `COMBINADO`, hasta 5 apuestas por tiquete.
- **Baloto:** jugadas manuales o aleatorias (5 números del 1 al 43 + superbalota del 1 al 16), hasta 10 por tiquete.
- **Tiquetes:** venta, consulta, anulación con plazo y motivo, y pago de premios con control de caducidad.
- **Caja diaria:** resumen y cierre con clasificación `CUADRADA`, `SOBRANTE` o `FALTANTE`.
- **Documentación interactiva** con Swagger UI (OpenAPI 3.0).

## 🏗️ Arquitectura

Arquitectura por capas: las rutas delegan en controladores, que llaman a servicios con las reglas de negocio.

```
src/
├── server.js            # Arranque del servidor HTTP
├── app.js               # Configuración de Express (CORS, JSON, Swagger, rutas, errores)
├── config/              # Lectura de variables de entorno
├── routes/              # Definición de endpoints + anotaciones OpenAPI
├── controllers/         # Adaptan HTTP ⇄ servicios
├── services/            # Reglas de negocio (auth, sorteos, tiquetes, chance, baloto, caja)
├── middlewares/         # Autenticación/roles y manejo de errores
├── data/store.js        # Base de datos en memoria con datos de ejemplo
├── docs/swagger.js      # Especificación OpenAPI (componentes y esquemas)
└── utils/               # AppError y utilidades de fechas
tests/                   # Pruebas con Jest + Supertest
docs/                    # Documentación adicional (matriz de trazabilidad)
```

> ⚠️ **Nota:** los datos viven **en memoria**. Al reiniciar el servidor se restablecen los datos de ejemplo.

## ✅ Prerrequisitos

- [Node.js](https://nodejs.org/) **18 o superior** (incluye `npm`)
- [Git](https://git-scm.com/)

Verifique las versiones instaladas:

```bash
node --version
npm --version
git --version
```

## 🚀 Instalación

```bash
# 1. Clonar el repositorio
git clone https://github.com/Tomas0512/Documentaci-nApi.git
cd Documentaci-nApi

# 2. Instalar dependencias
npm install

# 3. Crear el archivo de configuración a partir del ejemplo
cp .env.example .env        # En Windows (CMD): copy .env.example .env

# 4. Iniciar el servidor
npm start                   # o  npm run dev  para recarga automática con nodemon
```

El servidor queda disponible en `http://localhost:3000`. Compruébelo con:

```bash
curl http://localhost:3000/health
# {"estado":"ok","hora":"..."}
```

## 🔧 Variables de entorno

Copie `.env.example` a `.env` y ajuste los valores. Todas son opcionales (hay valores por defecto).

| Variable | Descripción | Por defecto |
|----------|-------------|-------------|
| `PORT` | Puerto del servidor | `3000` |
| `JWT_SECRET` | Clave para firmar los tokens (**cámbiela en producción**) | `cambiar-este-secreto` |
| `JWT_EXPIRES_IN` | Vigencia del token | `8h` |
| `ZONA_HORARIA` | Zona horaria para calcular el día de caja | `America/Bogota` |
| `MINUTOS_ANULACION` | Minutos que tiene un vendedor para anular un tiquete | `10` |
| `MINUTOS_CIERRE_VENTAS` | Minutos antes del sorteo en que se cierran las ventas | `15` |
| `APUESTA_MIN_CHANCE` | Valor mínimo de una apuesta de chance (COP) | `500` |
| `APUESTA_MAX_CHANCE` | Valor máximo de una apuesta de chance (COP) | `50000` |
| `VALOR_BALOTO` | Valor de cada jugada de Baloto (COP) | `5700` |
| `DIAS_CADUCIDAD_PREMIO` | Días para cobrar un premio tras jugarse el sorteo | `365` |

## 💡 Uso

### Usuarios de ejemplo

| Usuario | Contraseña | Rol |
|---------|------------|-----|
| `admin` | `admin123` | ADMIN |
| `vendedor1` | `vende123` | VENDEDOR |
| `vendedor2` | `vende456` | VENDEDOR |

### Flujo básico

```bash
# 1. Iniciar sesión (copie el "token" de la respuesta)
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"usuario":"vendedor1","password":"vende123"}'

# 2. Vender un tiquete de chance en el sorteo 1
curl -X POST http://localhost:3000/api/v1/tickets/chance \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d '{"sorteoId":1,"apuestas":[{"numero":"1234","valor":2000}]}'

# 3. Consultar el tiquete por su código
curl http://localhost:3000/api/v1/tickets/<CODIGO> -H "Authorization: Bearer <TOKEN>"

# 4. Ver el resumen de caja del día
curl http://localhost:3000/api/v1/caja/resumen -H "Authorization: Bearer <TOKEN>"
```

### Endpoints principales

| Método | Ruta | Rol | Descripción |
|--------|------|-----|-------------|
| POST | `/api/v1/auth/login` | Público | Autenticar usuario |
| GET | `/api/v1/auth/perfil` | Autenticado | Perfil del usuario |
| GET | `/api/v1/sorteos` · `/:id` | Autenticado | Listar / consultar sorteos |
| POST | `/api/v1/sorteos` | ADMIN | Crear sorteo |
| POST | `/api/v1/sorteos/:id/resultado` | ADMIN | Registrar resultado y liquidar |
| POST | `/api/v1/tickets/chance` | VENDEDOR | Vender chance |
| POST | `/api/v1/tickets/baloto` | VENDEDOR | Vender Baloto |
| GET | `/api/v1/tickets` · `/:codigo` | Autenticado | Listar / consultar tiquetes |
| POST | `/api/v1/tickets/:codigo/anular` | Autenticado | Anular tiquete |
| POST | `/api/v1/tickets/:codigo/pagar` | VENDEDOR | Pagar premio |
| GET | `/api/v1/caja/resumen` | Autenticado | Resumen de caja |
| POST | `/api/v1/caja/cierre` | VENDEDOR | Cerrar caja del día |

## 📖 Documentación de la API

Con el servidor en marcha, abra la documentación interactiva (Swagger UI):

👉 **http://localhost:3000/api-docs**

Para probar endpoints protegidos: ejecute `POST /auth/login`, copie el `token` y péguelo en el botón **Authorize**.
La especificación en JSON está en `http://localhost:3000/api-docs.json`.

Las funciones críticas del backend están documentadas con **JSDoc** (parámetros, retornos, errores y etiqueta `@traceability`).

## 🧪 Pruebas

```bash
npm test
```

Ejecuta 20 pruebas (Jest + Supertest) sobre autenticación, reglas de chance y Baloto, tiquetes y caja.

## 🔗 Trazabilidad de requisitos

La relación entre historias de usuario, código y pruebas está en
[`docs/MATRIZ_TRAZABILIDAD.md`](docs/MATRIZ_TRAZABILIDAD.md).

## 📄 Licencia

Proyecto con fines académicos (SENA · Análisis y Desarrollo de Software).
