# EventHub – Plataforma Full Stack de Gestión de Eventos y Reservaciones

Plataforma web modular para la publicación, administración, reservación y validación de entradas de eventos, desarrollada con **Node.js + Express 5**, **MongoDB Atlas**, **Nuxt 3 (Vue 3 + Tailwind CSS)** y servicios **AWS**.

---

## 1. Arquitectura General

El sistema implementa una arquitectura cliente-servidor desacoplada con separación estricta de responsabilidades:

- **Frontend (`frontend/`):** Aplicación SPA/SSR en **Nuxt 3 + Tailwind CSS** que consume la API REST mediante HTTP (`useApi.ts` y `useAuth.ts`).
- **Backend (`backend/`):** API REST modular en **Express 5** organizada por capas:
  - `routes/` → Definición de endpoints, rate limiting, autenticación y autorización.
  - `validators/` → Validación estricta de entrada con **Zod** (`validateRequest`).
  - `controllers/` → Manejo de petición/respuesta HTTP.
  - `services/` → Lógica de negocio, transacciones atómicas y comunicación con AWS.
  - `models/` → Esquemas e índices en **Mongoose / MongoDB**.
  - `middlewares/` → `authenticate`, `authorize` (RBAC), `errorHandler`, `queryHelper`, `uploadMiddleware`, `helmet`, `cors`, `rateLimit`.
- **Servicios Cloud (AWS):** Amazon SES (correos), Amazon S3 (almacenamiento multimedia y reportes), AWS Lambda + API Gateway (generación asíncrona de reportes) y AWS EventBridge Scheduler (tareas programadas).

### Diagrama de Componentes

```mermaid
flowchart LR
    User["Usuario (Attendee / Organizer / Admin)"] --> Frontend["Frontend Nuxt 3 (Puerto 3001)"]
    Frontend -->|HTTP REST + JWT| Backend["Backend Express 5 (Puerto 3000)"]
    Frontend -->|Sign-In OAuth 2.0| Google["Google Identity Services"]
    Backend -->|Verify idToken| Google
    Backend -->|Mongoose ODM| MongoDB[("MongoDB Atlas")]
    Backend -->|SendEmailCommand| SES["Amazon SES"]
    Backend -->|Multer-S3 / PutObject| S3["Amazon S3"]
    Backend -->|HTTPS| APIGW["Amazon API Gateway"]
    APIGW --> Lambda["AWS Lambda eventhub-event-report (CSV)"]
    Lambda --> MongoDB
    Lambda --> S3
    EventBridge["AWS EventBridge Scheduler (diario 11:00 PM)"] --> DailyJob["AWS Lambda eventhub-daily-job"]
    DailyJob --> MongoDB
    DailyJob --> S3
    DailyJob --> SES
```

---

## 2. Diagrama de Base de Datos (MongoDB)

```mermaid
erDiagram
    User ||--o{ Event : "organiza (organizer)"
    User ||--o{ Booking : "realiza (user)"
    User ||--o{ Ticket : "posee (user)"
    User ||--o{ Review : "escribe (user)"
    Category ||--o{ Event : "clasifica (category)"
    Event ||--o{ Booking : "recibe (event)"
    Event ||--o{ Ticket : "genera (event)"
    Event ||--o{ Review : "tiene (event)"
    Booking ||--|{ Ticket : "emite (booking)"

    User {
        ObjectId _id
        String name
        String email
        String password
        String role
        String authProvider
        String googleId
        Boolean isEmailVerified
    }

    Category {
        ObjectId _id
        String name
        String slug
        String description
        Boolean isActive
    }

    Event {
        ObjectId _id
        String title
        String description
        ObjectId category
        String location
        Date date
        Number capacity
        Number availableSpots
        Number price
        String status
        ObjectId organizer
        Number averageRating
    }

    Booking {
        ObjectId _id
        ObjectId user
        ObjectId event
        Number quantity
        Number unitPrice
        Number totalPrice
        String status
    }

    Ticket {
        ObjectId _id
        ObjectId booking
        ObjectId event
        ObjectId user
        String code
        String status
        Date usedAt
        ObjectId validatedBy
    }

    Review {
        ObjectId _id
        ObjectId event
        ObjectId user
        Number rating
        String comment
        Boolean isHidden
    }
```

---

## 3. Documentación de Endpoints

Con el backend encendido, la documentación interactiva **OpenAPI 3.0 (Swagger UI)** está disponible en:

- `http://localhost:3000/api/docs`

### Resumen de módulos principales

| Módulo         | Prefijo           | Descripción                                                                                                             |
| :------------- | :---------------- | :---------------------------------------------------------------------------------------------------------------------- |
| Salud          | `/api/health`     | Verificación de estado del servidor                                                                                     |
| Autenticación  | `/api/auth`       | Registro, Login JWT, Google OAuth 2.0, Refresh Token, Logout, Verificación de Email, Recuperación de contraseña y `/me` |
| Administración | `/api/admin`      | Estadísticas globales, listado/filtrado de usuarios, cambio de roles y consulta de reservaciones                        |
| Categorías     | `/api/categories` | CRUD de categorías de eventos                                                                                           |
| Eventos        | `/api/events`     | Catálogo público, filtros avanzados, publicación, cancelación y carga de imágenes a S3                                  |
| Reseñas        | `/api/reviews`    | Calificaciones, promedio por evento y moderación                                                                        |
| Dashboard      | `/api/dashboard`  | Métricas de ocupación e ingresos para organizadores, reporte CSV por evento (Lambda) y reportes diarios del cron         |
| Reservaciones  | `/api/bookings`   | Reserva atómica sin sobreventa, historial, detalle y cancelación con liberación de cupos                                |
| Entradas       | `/api/tickets`    | Entradas digitales con QR firmado (HMAC) y validación en puerta de un solo uso                                          |

---

## 4. Variables de Entorno Requeridas

### Backend (`backend/.env`)

```env
PORT=3000
NODE_ENV=development

# Base de datos
MONGODB_URI=mongodb+srv://<usuario>:<password>@<cluster>.mongodb.net/eventhub?retryWrites=true&w=majority

# JWT
JWT_SECRET=<secreto_access_token>
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=<secreto_refresh_token>
JWT_REFRESH_EXPIRES_IN=7d

# CORS y enlaces de correo
CLIENT_URL=http://localhost:3001

# AWS (S3 y SES)
AWS_REGION=us-east-1
AWS_SES_REGION=us-east-2
AWS_ACCESS_KEY_ID=<iam_access_key>
AWS_SECRET_ACCESS_KEY=<iam_secret_key>
AWS_S3_BUCKET=<nombre_bucket_s3>
AWS_SES_FROM_EMAIL=<correo_verificado_ses>

# Google OAuth 2.0
GOOGLE_CLIENT_ID=<client_id>.apps.googleusercontent.com

# Entradas QR
QR_SECRET=<secreto_hmac_para_qr>

# Reportes serverless (salida ReportsApiUrl del despliegue SAM)
REPORTS_LAMBDA_URL=https://<api-id>.execute-api.<region>.amazonaws.com/report
LAMBDA_SHARED_SECRET=<mismo_valor_que_el_parametro_LambdaSharedSecret>
```

> El usuario IAM del backend necesita, además de los permisos de imágenes, `s3:ListBucket` y `s3:GetObject` sobre el prefijo `reports/` para listar y descargar los reportes diarios.

### Frontend (`frontend/.env`)

```env
NUXT_PUBLIC_API_BASE=http://localhost:3000/api
NUXT_PUBLIC_GOOGLE_CLIENT_ID=<client_id>.apps.googleusercontent.com
```

---

## 5. Instalación y Ejecución Local

### Requisitos previos

- Node.js 20+
- Cuenta en MongoDB Atlas (o MongoDB local)
- Credenciales AWS (S3 / SES) y Google Cloud Console (OAuth Client ID)

### 1. Clonar e instalar dependencias

```bash
git clone <url-del-repositorio>
cd Proyecto-Final-EVENTHUB-Web2-2026-IIIC-ISW-621

# Instalar dependencias del backend
cd backend
npm install

# Instalar dependencias del frontend
cd ../frontend
npm install
```

### 2. Crear el primer usuario Administrador (Seed)

El registro público asigna únicamente el rol básico `attendee` por seguridad. Para inicializar el primer administrador (o promover una cuenta existente):

```bash
cd backend
npm run seed:admin
```

_(Opcionalmente define `ADMIN_EMAIL`, `ADMIN_PASSWORD` y `ADMIN_NAME` en `backend/.env` antes de correr el script)._

### 3. Levantar los servidores en desarrollo

- **Terminal 1 (Backend - Puerto 3000):**
  ```bash
  cd backend
  npm run dev
  ```
- **Terminal 2 (Frontend - Puerto 3001):**
  ```bash
  cd frontend
  npm run dev -- --port 3001
  ```

### 4. Ejecutar Pruebas Automatizadas (Jest + Supertest)

```bash
cd backend
npm test

# Pruebas unitarias de las funciones serverless (node:test)
cd ../serverless-reports
npm install
npm test
```

### 5. Desplegar las funciones serverless (AWS SAM)

La carpeta `serverless-reports/` es independiente del backend y contiene dos Lambdas definidas en `template.yaml`:

| Función                 | Disparador                                      | Qué hace                                                                                                                                                                 |
| :---------------------- | :---------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eventhub-event-report` | API Gateway (HTTP API) `POST /report`           | Recibe `{ eventId }`, consulta MongoDB, genera el CSV del evento, lo guarda en `reports/events/` de S3 y devuelve una URL pre-firmada (15 min). Exige el header `x-lambda-secret`. |
| `eventhub-daily-job`    | EventBridge Scheduler `cron(0 23 * * ? *)` (hora de Costa Rica) | Marca como `finished` los eventos terminados y completa sus reservaciones, envía recordatorios por SES de los eventos de las próximas 24 h y guarda el reporte diario de cada organizador en `reports/organizers/<id>/`, avisándole por correo. |

Requisitos: [AWS CLI](https://aws.amazon.com/cli/) configurado y [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html).

```bash
cd serverless-reports
npm install
sam build
sam deploy --guided
```

`sam deploy --guided` pide los parámetros `MongoDbUri`, `LambdaSharedSecret`, `ReportsBucket`, `SesFromEmail`, `SesRegion` y `ClientUrl`. Al terminar muestra la salida `ReportsApiUrl`, que va en `REPORTS_LAMBDA_URL` del backend. En MongoDB Atlas hay que permitir el acceso de red desde Lambda (por ejemplo `0.0.0.0/0`, usando un usuario de base de datos con permisos solo sobre `eventhub`).

Para probar el cron sin esperar a las 11:00 PM:

```bash
aws lambda invoke --function-name eventhub-daily-job salida.json
sam logs -n DailyJobFunction --tail
```

Las ejecuciones automáticas quedan registradas en CloudWatch Logs con la línea `Daily job EventHub: {...}`.

---

## 6. Integraciones Externas

- **MongoDB Atlas:** Persistencia principal de documentos, índices únicos y agregaciones analíticas.
- **Google OAuth 2.0 (`google-auth-library`):** Verificación criptográfica de `idToken` emitidos por Google Identity Services.
- **Amazon SES (`@aws-sdk/client-ses`):** Envío transaccional real de correos de verificación, recuperación de contraseña y confirmaciones.
- **Amazon S3 (`@aws-sdk/client-s3` + `multer-s3`):** Almacenamiento externo de imágenes de eventos y reportes generados.
- **AWS Lambda + API Gateway + EventBridge Scheduler (`serverless-reports/`):** Generación de reportes CSV por evento bajo demanda (el backend llama a API Gateway con un secreto compartido) y cron diario que finaliza eventos, envía recordatorios y genera los reportes diarios de los organizadores.
