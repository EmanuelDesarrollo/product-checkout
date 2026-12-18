# Product Checkout

App web para comprar un producto con tarjeta de crédito a través de un proveedor de pagos externo (en sandbox). Monorepo con una API en NestJS (arquitectura hexagonal), una SPA en React y la infraestructura en AWS con CDK.

|                 | URL                                                           |
| --------------- | ------------------------------------------------------------- |
| **Repositorio** | https://github.com/EmanuelDesarrollo/product-checkout         |
| **App web**     | https://d2byp4fl18o98q.cloudfront.net                         |
| **API**         | https://aw98hus8t6.execute-api.us-east-2.amazonaws.com/api/v1 |
| **Swagger**     | https://aw98hus8t6.execute-api.us-east-2.amazonaws.com/docs   |

**Tarjetas de prueba (sandbox):** `4242 4242 4242 4242` se aprueba y `4111 1111 1111 1111` se rechaza. Sirve cualquier fecha futura y cualquier CVC de 3 dígitos.

## Flujo

1. **Producto:** nombre, descripción, precio, imagen y stock disponible.
2. **Tarjeta y entrega** (modal): valida la tarjeta con Luhn, detecta si es VISA o Mastercard y muestra su logo. Pide los datos de entrega. La tarjeta se tokeniza **directamente con el proveedor**.
3. **Resumen** (backdrop): producto + tarifa base + envío = total, con los montos calculados por el backend. Hay que aceptar los términos del proveedor para pagar.
4. **Estado final:** aprobado, rechazado o error, consultado por polling.
5. **Vuelta al producto**, con el stock actualizado.

Si el usuario recarga la página, la app recupera su progreso: el paso, el producto, la cantidad, el cliente, la entrega y la transacción. Nunca guarda los datos de la tarjeta.

## Arquitectura

```mermaid
flowchart LR
  U[Navegador] -->|HTTPS| CF[CloudFront + headers de seguridad]
  CF -->|OAC| S3[(S3 privado: SPA)]
  U -->|tokeniza la tarjeta con la llave pública| PP[Proveedor de pagos]
  U -->|HTTPS + CORS| AG[API Gateway HTTP API + throttling]
  AG --> L[Lambda: NestJS]
  L --> DB[(DynamoDB: 4 tablas)]
  L -->|cobro con la llave privada + firma| PP
  L -->|secretos al arrancar| SSM[SSM Parameter Store]
```

### Backend: hexagonal (Ports & Adapters) + Railway Oriented Programming

```
apps/api/src
├── domain/          entidades, value objects, errores tipados, FeeCalculator y puertos (interfaces)
├── application/     casos de uso: cada uno es una pipeline de Result<T, E>
├── infrastructure/  adaptadores de salida: DynamoDB, proveedor de pagos, config/SSM, reloj, ids
├── presentation/    adaptadores de entrada: controllers HTTP, DTOs y el mapeo Result → HTTP
└── shared/result.ts el tipo Result propio, con ok, fail, map, andThen y sus versiones async
```

- **El dominio no conoce NestJS, DynamoDB, HTTP ni al proveedor.** Las dependencias apuntan hacia adentro y los módulos de Nest solo inyectan los puertos por token.
- **Los errores de negocio no lanzan excepciones:** se devuelven como `fail('OUT_OF_STOCK')`, por ejemplo. `presentation` los traduce a HTTP: NOT_FOUND → 404, validación → 400, OUT_OF_STOCK → 409 y PAYMENT_PROVIDER_ERROR → 502.
- **Los controllers son delgados:** validan el DTO, llaman al caso de uso y mapean el resultado. No hay capa de "services": la lógica vive en los casos de uso.

### Frontend: features + Redux (Flux)

```
apps/web/src
├── app/        store, persistencia, router y hooks tipados
├── features/   products (listado y detalle) y checkout (modal, resumen, estado, slice y thunks)
└── shared/     cliente de la API, tarjeta (funciones puras), ui, formato e ids
```

## Decisiones

- **Reserva de stock:** al crear la transacción en PENDING se descuenta el stock con un `UpdateItem` condicional (`stock >= :qty`). Si la transacción termina DECLINED, VOIDED o ERROR, el stock se devuelve. Así nunca se cobra un producto sin stock y dos compradores no pueden tomar la última unidad.
- **Idempotencia:** `POST /transactions` exige el header `Idempotency-Key`, un UUID v4 que genera el front.
  - La llave se guarda en Redux, y se persiste, **antes** de enviar la petición.
  - El backend la usa como `id` de la transacción, con un `PutItem` condicional.
  - Un reintento o un refresh a mitad del pago devuelve la misma transacción (200) y no cobra dos veces.
- **Estado final por polling:** `GET /transactions/:id` sincroniza con el proveedor mientras la transacción esté PENDING.
  - Los efectos (entrega ASSIGNED/CANCELLED y devolución de stock) se aplican **una sola vez**, con una transición condicional `status = PENDING`.
  - El front consulta cada 2 s, hasta 1 minuto.
  - Los webhooks quedan fuera de alcance.
- **Los montos los calcula siempre el backend:** el front no envía ningún monto. La tarifa base es de $3.000 y el envío de $10.000, configurables con `BASE_FEE_IN_CENTS` y `DELIVERY_FEE_IN_CENTS`. Todos los montos se guardan en centavos COP, como enteros.
- **La tarjeta nunca llega a nuestro backend:**
  - El front la tokeniza con la llave pública del proveedor; el backend solo recibe el token.
  - El número, el CVC y el vencimiento viven solo en el estado local del formulario.
  - Ningún dato de la tarjeta viaja en acciones de Redux.
  - El token vive solo en memoria: si el usuario recarga en el resumen, vuelve al formulario con lo demás precargado.
- **Una entrega por transacción:** la entrega usa el mismo id de su transacción. Se crea en PENDING y pasa a ASSIGNED si el pago se aprueba, o a CANCELLED si no.
- **Una sola Lambda con Nest completo:** se compila con `nest build` (tsc), porque Nest necesita la metadata de decoradores, y luego esbuild empaqueta ese JS ya compilado. El HTTP API usa el stage `$default` para que Swagger funcione sin prefijos.
- **Región us-east-2:** la cuenta de AWS bloquea us-east-1 con una política de la organización. Por eso CloudFront usa su dominio por defecto: un certificado propio tendría que crearse en us-east-1.

## Modelo de datos (DynamoDB, una tabla por entidad)

Los montos van en **centavos COP (enteros)** y las fechas en ISO 8601.

```mermaid
erDiagram
  PRODUCT ||--o{ TRANSACTION : "se compra en"
  CUSTOMER ||--o{ TRANSACTION : "paga"
  TRANSACTION ||--|| DELIVERY : "genera"
  PRODUCT {
    string id PK
    string name
    string description
    int priceInCents
    int stock
    string imageUrl
  }
  CUSTOMER {
    string id PK
    string fullName
    string email "GSI email-index"
    string phone
  }
  TRANSACTION {
    string id PK "= Idempotency-Key"
    string reference
    string productId FK
    string customerId FK
    int quantity
    int productAmountInCents
    int baseFeeInCents
    int deliveryFeeInCents
    int totalInCents
    string currency
    string status "PENDING, APPROVED, DECLINED, VOIDED, ERROR"
    string providerTransactionId
  }
  DELIVERY {
    string id PK "= id de la transacción"
    string transactionId FK "GSI transactionId-index"
    string customerId FK
    string productId FK
    int quantity
    string recipientName
    string phone
    string addressLine
    string city
    string region
    string postalCode
    string status "PENDING, ASSIGNED, CANCELLED"
  }
```

| Tabla          | Clave | Índice (GSI)          | Notas                                                                                                              |
| -------------- | ----- | --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `products`     | `id`  |                       | Lo carga el seed: no hay endpoint para crear productos. El stock se descuenta con un `UpdateItem` condicional.     |
| `customers`    | `id`  | `email-index`         | Si el email ya existe, se reutiliza el cliente.                                                                    |
| `transactions` | `id`  |                       | El `id` es el `Idempotency-Key`, con un `PutItem` condicional para no duplicar. Los montos se guardan desglosados. |
| `deliveries`   | `id`  | `transactionId-index` | Se crea en PENDING junto con la transacción. Pasa a ASSIGNED si el pago se aprueba, o a CANCELLED si no.           |

Todas las tablas tienen además `createdAt` y `updatedAt`. Son on-demand, con point-in-time recovery, y `RETAIN` en productos y transacciones.

## API (prefijo `/api/v1`)

Toda la API está documentada en [Swagger](https://aw98hus8t6.execute-api.us-east-2.amazonaws.com/docs).

| Método | Ruta                           | Descripción                                                                                                                |
| ------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/products`                    | Lista de productos con su stock                                                                                            |
| GET    | `/products/:id`                | Detalle de un producto                                                                                                     |
| GET    | `/quotes?productId=&quantity=` | Montos calculados por el backend                                                                                           |
| GET    | `/payment-config`              | Tokens de aceptación y enlaces a los términos del proveedor                                                                |
| POST   | `/transactions`                | Header `Idempotency-Key`. Crea la transacción en PENDING, reserva el stock y cobra. Responde 201, o 200 si es un reintento |
| GET    | `/transactions/:id`            | Estado actual; sincroniza con el proveedor si está PENDING                                                                 |
| GET    | `/customers/:id`               | Cliente, con el email enmascarado                                                                                          |
| GET    | `/deliveries/:id`              | Entrega                                                                                                                    |

Todos los errores tienen el mismo formato: `{ statusCode, error, message }`, con un código estable en `error` (por ejemplo `OUT_OF_STOCK`).

## Tests y cobertura

Los tests usan Jest en todo el monorepo, con un `coverageThreshold` global de 80% en `api` y `web`. Si la cobertura baja de ese valor, el CI falla.

| Paquete | Suites | Tests | Statements                                    | Branches | Functions | Lines  |
| ------- | ------ | ----- | --------------------------------------------- | -------- | --------- | ------ |
| `api`   | 49     | 418   | 99.91%                                        | 94.64%   | 100%      | 100%   |
| `web`   | 24     | 214   | 99.58%                                        | 94.78%   | 99.39%    | 99.83% |
| `infra` | 1      | 17    | tests de los templates de CDK (sin threshold) |          |           |        |

- **API:**
  - dominio y casos de uso: cada caso de uso cubre el camino feliz y cada error;
  - adaptadores: DynamoDB con `aws-sdk-client-mock` y el HTTP del proveedor mockeado;
  - controllers, con supertest.
- **Web:** funciones de tarjeta (100%), slices, thunks con la API mockeada y pantallas con React Testing Library.
- **Infra:** bucket privado, OAC, headers de seguridad, IAM de mínimo privilegio, throttling y que no haya secretos en el entorno de la Lambda.

Algunas ramas de los controllers aparecen como no cubiertas, pero no es lógica sin probar: es el código que TypeScript genera para la metadata de decoradores de Nest.

**Deuda conocida:** en algunas máquinas los tests del front muestran warnings de `act(...)` de React Testing Library. Vienen de respuestas del mock que llegan fuera de `act()`, y que pase o no depende de los tiempos de cada máquina. No afectan el resultado ni la cobertura.

## Seguridad

- **Front:** CloudFront agrega a todas las respuestas:
  - HSTS (2 años, `preload`);
  - una CSP estricta, sin `unsafe-inline`, que solo permite llamadas a la API y al proveedor;
  - `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP y CORP.

  El sitio tiene **A+ (135/100) en [Mozilla Observatory](https://developer.mozilla.org/en-US/observatory/analyze?host=d2byp4fl18o98q.cloudfront.net)**.

- **API:**
  - `helmet` en Nest;
  - CORS restringido al dominio de CloudFront;
  - `ValidationPipe` con `whitelist` y `forbidNonWhitelisted`;
  - throttling en API Gateway: 20 req/s, con ráfagas de 50.
- **Secretos:** la llave privada y el secreto de integridad viven en SSM Parameter Store como SecureString. La Lambda los lee al arrancar; no están en el código, ni en el template, ni en las variables de entorno.
- **IAM de mínimo privilegio:** la Lambda solo accede a sus 4 tablas y a sus parámetros de SSM. El bucket es privado y solo CloudFront puede leerlo.
- **Logs:** nunca se registran tokens, llaves ni datos de tarjeta, y los emails se enmascaran.

## Cómo correrlo en local

Requisitos: Node 22+, Yarn 1 y Docker.

```bash
yarn install
cp .env.example .env            # completar las variables del proveedor (sandbox)
yarn db:up                      # DynamoDB Local en Docker (y un visor de datos)
yarn workspace api seed         # crea las tablas e inserta 3 productos de ejemplo
yarn dev                        # API en http://localhost:3000 y web en http://localhost:5173
```

| Comando                                              | Qué hace                             |
| ---------------------------------------------------- | ------------------------------------ |
| `yarn test:cov`                                      | Tests con cobertura de `api` y `web` |
| `yarn workspace infra test`                          | Tests de la infraestructura          |
| `yarn lint` / `yarn typecheck` / `yarn format:check` | Calidad de código                    |

## Despliegue (AWS CDK)

Hay tres stacks en `us-east-2`:

- **Data:** las tablas de DynamoDB.
- **Web:** S3 + CloudFront.
- **Api:** Lambda + HTTP API.

El CORS de la API toma el dominio de CloudFront directamente del stack Web.

```bash
yarn workspace infra deploy     # compila la API y el front, y despliega los 3 stacks
```

El script `infra/scripts/cdk.sh` compila el front con la URL de la API desplegada, que toma del output del stack, y con las variables **públicas** del proveedor. Nunca lee la llave privada.

Los secretos del proveedor se cargan una sola vez en SSM, en `/product-checkout/payment-provider/*`.

**CI:** GitHub Actions (`.github/workflows/ci.yml`) corre formato, lint, tipos, tests y cobertura en cada PR y en cada push a `develop` y `master`.

**Siguiente paso:** CD automático con OIDC hacia AWS, y webhooks del proveedor en vez de polling.

## Uso de IA

El proyecto se construyó con **Claude Code** (modelo **Claude Opus**, de Anthropic) como asistente de desarrollo, con un enfoque de **desarrollo guiado por especificación** (_spec-driven development_):

1. **Especificación primero.** Antes de escribir código se redactó `.claude/CLAUDE.md`, que fija el producto, la arquitectura hexagonal, el modelo de datos, el contrato de la API, la integración con el proveedor y las reglas no negociables de seguridad. También `.claude/PLAN.md`, con 14 tareas y los riesgos técnicos.
2. **Plan por tarea.** En cada tarea la IA proponía un plan breve (archivos y por qué) y el autor lo aprobaba antes de codificar.
3. **Implementación con tests.** La IA escribía el código junto con sus tests, en PRs pequeños de una tarea cada uno. Lo verificaba con lint, tipos, cobertura, el navegador real contra el sandbox y el despliegue en AWS.
4. **Revisión humana.** El autor revisó cada PR, **hizo todos los commits él mismo** y tomó las decisiones de negocio y de infraestructura, por ejemplo la región, el modelo de ramas y qué recortar.

**En qué se usó:** el diseño de la arquitectura y del modelo de datos, la implementación del backend, el front y el CDK, los tests, la depuración de problemas reales y esta documentación. Algunos de esos problemas:

- un import CommonJS que fallaba en Vite;
- la región de AWS bloqueada por la organización;
- la firma de integridad del proveedor;
- el empaquetado de Nest con esbuild.

Por regla de la especificación, las llaves del proveedor nunca se escribieron en el código ni se commitearon, y el nombre del proveedor no aparece en el repo.
