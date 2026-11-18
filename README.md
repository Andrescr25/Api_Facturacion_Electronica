# 🧾 API Facturación Electrónica CR

API REST para emitir comprobantes electrónicos ante el Ministerio de Hacienda de Costa Rica,
**versión 4.4** (Decreto 44739-H, Resolución MH-DGT-RES-0027-2024), incluida la actualización
del *Anexo y Estructuras* con la bitácora al **22/04/2026** (obligatoria desde el 01/11/2026).

La idea central: **los sistemas cliente (POS, contabilidad) solo envían datos del negocio** y esta
API calcula todo lo de Hacienda (base sin IVA, impuesto, totales, desglose, clave, fecha, firma).
Cuando Hacienda cambia algo, se corrige aquí una vez y todos los clientes quedan al día.

## ✨ Características

- **Factura (01)**, **Nota de Débito (02)**, **Nota de Crédito (03)**, **Tiquete (04)** y **Mensaje de Receptor** (05/06/07) en v4.4
- **Cálculos de Hacienda en la API**: precios con o sin IVA incluido, descuentos con su código (nota 20), mercancías/servicios según el CAByS, exento/no sujeto, desglose por tarifa y medios de pago
- **Firma XAdES-EPES** (Anexo 2): política v4.4 con digest SHA-256, canonicalización exclusiva, `SigningCertificate` y `DataObjectFormat`, con [xadesjs](https://github.com/PeculiarVentures/xadesjs)
- **Fechas en hora de Costa Rica** (`YYYY-MM-DDThh:mm:ss-06:00`), iguales en `FechaEmision` y en la clave
- **Envío resiliente**: si Hacienda no responde, el comprobante queda firmado y el poller lo reenvía; si Hacienda nunca lo recibió (404), se reenvía
- **Multiempresa**: cada emisor con sus credenciales cifradas (AES-256-GCM) y sus documentos aislados
- **Autenticación**: Firebase Auth (panel web) + API Keys `sk_live_` (integraciones), con límite mensual por emisor
- **Correo al cliente** con PDF y XML solo cuando Hacienda **acepta**
- **PDF** con Puppeteer + plantilla EJS, guardado en Firebase Storage

---

## 🚀 Setup local

Pre-requisitos: Node.js ≥ 20, PostgreSQL, un proyecto de Firebase y `xmllint` (para las pruebas
contra los XSD oficiales; viene con libxml2).

```bash
npm install
cp .env.example .env        # completar los valores
npx prisma db push          # crea/actualiza las tablas
npm run dev                 # http://localhost:3000/health
```

---

## 🗂️ Estructura

```
src/
├── controllers/          FacturacionController (emitir, estado, PDF, XML), Configuracion, ApiKeys, Catálogos…
├── services/
│   ├── FacturacionService.ts   Emisión: configuración del emisor → cálculos → clave/fecha/XML → firma → envío
│   ├── EnvioHaciendaService.ts Envío, reenvío y consulta del API de Hacienda (Anexo 3)
│   └── NotificacionService.ts  Correo al cliente cuando Hacienda acepta
├── models/
│   ├── CatalogoHacienda.ts     Catálogos v4.4 (notas del anexo) — fuente de tipos y validaciones
│   └── FacturaTypes.ts         Entrada (datos del negocio) y comprobante calculado
├── utils/
│   ├── HaciendaConfig.ts       Versión, namespaces, política de firma y URLs ← primer lugar a tocar si Hacienda cambia
│   ├── HaciendaCalculos.ts     Montos de línea y resumen (reglas del Anexo 1)
│   ├── HaciendaXmlGenerator.ts XML v4.4 en el orden del XSD
│   ├── HaciendaSigner.ts       Firma XAdES-EPES
│   ├── HaciendaFechas.ts       Fecha de emisión en hora de Costa Rica
│   ├── HaciendaUtils.ts        Clave (50) y consecutivo (20)
│   ├── HaciendaAuthService.ts  Token del IdP (caché de 5 min)
│   └── HaciendaPollerService.ts Reenvíos y consultas cada 5 minutos
└── validators/               Zod: comprobante, mensaje de receptor
tests/
├── fixtures/xsd/             XSD oficiales v4.4 + xmldsig (W3C) para validar lo que genera la API
├── soporte/                  Datos y llave .p12 de prueba, validador con xmllint
├── unit/                     Cálculos, XML contra XSD, firma, clave, cifrado
└── integration/              Salud y autenticación
```

---

## 📡 Endpoints

Todos (excepto `/health`) llevan `Authorization: Bearer <token>`: un Firebase ID Token (panel)
o una API Key `sk_live_…`. Las rutas de emisión exigen API Key y cuentan para el límite mensual.

### Emisión

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/api/facturas/emitir` | Factura Electrónica (01) — requiere `receptor` |
| `POST` | `/api/facturas/tiquete/emitir` | Tiquete Electrónico (04) — `receptor` opcional |
| `POST` | `/api/facturas/nota-credito/emitir` | Nota de Crédito (03) — requiere `referencias` |
| `POST` | `/api/facturas/nota-debito/emitir` | Nota de Débito (02) — requiere `referencias` |
| `POST` | `/api/facturas/recepcion-compras` | Mensaje de Receptor (aceptar/rechazar un comprobante recibido) |
| `GET` | `/api/facturas/estado/:clave` | Estado actual; si está pendiente consulta a Hacienda en el momento |
| `GET` | `/api/facturas` | Historial del emisor (`?page=1&limit=20`) |
| `GET` | `/api/facturas/:clave/pdf` | PDF |
| `GET` | `/api/facturas/:clave/xml` | XML firmado |

**Body de emisión** (solo datos del negocio):

```json
{
  "factura": {
    "sucursal": 1,
    "caja": 1,
    "condicionVenta": "01",
    "preciosIncluyenImpuesto": true,
    "receptor": {
      "nombre": "Empresa Receptora SA",
      "tipoIdentificacion": "02",
      "identificacion": "3101654321",
      "correoElectronico": "contacto@empresa.com"
    },
    "lineas": [
      {
        "codigoCabys": "4321500000100",
        "cantidad": 2,
        "unidadMedida": "Unid",
        "detalle": "Licencia de software anual",
        "precioUnitario": 84750,
        "descuentos": [{ "monto": 8475, "codigo": "07" }],
        "codigoTarifaIVA": "08"
      }
    ],
    "mediosPago": [{ "tipo": "04" }]
  }
}
```

- `preciosIncluyenImpuesto: true`: precios y descuentos con IVA (precio de etiqueta); la API los pasa a la base sin IVA.
- `codigoTarifaIVA` (nota 8.1): `08` = 13 %, `04` = 4 %, `10` = exenta, `01`/`11` = no sujeta.
- `unidadMedida` (nota 15): unidad `Unid`, metro `M`, kilogramo `Kg`, servicios profesionales `Sp`… (`GET /api/catalogos`).
- `mediosPago` (nota 6): `01` efectivo, `02` tarjeta, `04` transferencia, `06` SINPE Móvil… Con más de uno, cada uno lleva `monto`.
- Notas de crédito/débito: `referencias: [{ tipoDocumento, numero (clave), fechaEmision, codigo, razon }]`.

**Respuesta (202):**

```json
{
  "message": "Hacienda recibió el comprobante; su resolución llega en unos minutos",
  "data": { "documentoId": "uuid", "clave": "506…", "consecutivo": "001000010100…", "estado": "ENVIADO" }
}
```

| Estado | Significado |
|--------|-------------|
| `CREADO` | Firmado y guardado; Hacienda aún no lo recibió (se reenvía solo, hasta 10 intentos) |
| `ENVIADO` | Hacienda lo recibió (202); falta su resolución |
| `ACEPTADO` / `RECHAZADO` | Resolución de Hacienda (se guarda su XML de respuesta) |
| `ERROR` | Hacienda no lo admitió al recibirlo, o no se pudo enviar; la causa queda en la bitácora |

Errores: **400** datos del comprobante inválidos · **422** configuración del emisor incompleta o
llave que no firma · **429** límite mensual alcanzado.

### Configuración del emisor

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/api/configuracion` | Datos del emisor (sin contraseñas ni llave) |
| `PUT` | `/api/configuracion` | Actualiza datos del emisor y credenciales del API de Hacienda |
| `POST` | `/api/configuracion/certificado` | Llave `.p12` + `pinCertificado` (multipart); se verifica antes de guardar |

```json
{
  "nombre": "Mi Empresa SA",
  "tipoIdentificacion": "02",
  "identificacion": "3101234567",
  "codigoActividad": "620100",
  "ubicacion": { "provincia": "1", "canton": "01", "distrito": "01", "otrasSenas": "100 m norte del parque" },
  "correos": ["facturas@empresa.com"],
  "usuarioAtv": "cpj-3-101-234567@prod.comprobanteselectronicos.go.cr",
  "passwordAtv": "…"
}
```

El usuario y la contraseña del API se generan en la **Oficina Virtual de TRIBU-CR** (Comprobantes
electrónicos / Tico Factura); no son los de ingreso a la Oficina Virtual. Hacienda exige del emisor:
código de actividad CIIU 4, ubicación y al menos un correo.

### Otros

`/api/keys` (API Keys), `/api/dashboard/stats|recent`, `/api/catalogos` (catálogos v4.4), `/api/auth/sync`.

---

## 🔐 Seguridad

- Contraseña del API de Hacienda y PIN de la llave cifrados con AES-256-GCM
- API Keys guardadas como hash SHA-256 (se muestran completas solo al crearlas)
- Aislamiento por emisor en documentos y API Keys
- Límite mensual por emisor (`limiteMensual`; `null` = sin límite), atómico y por mes en hora de Costa Rica
- CORS con lista blanca (`ALLOWED_ORIGINS`) y body máximo de 1 MB

---

## 🧪 Pruebas

```bash
npm test
```

Además de las pruebas unitarias, el XML generado (con y sin firma) se **valida contra los XSD
oficiales v4.4** con `xmllint`, y la firma se verifica criptográficamente con una llave de prueba
generada al vuelo. Sin `xmllint` instalado esas pruebas se omiten.

---

## 🔄 Mantenimiento cuando Hacienda publique cambios

1. Leer la bitácora del nuevo *Anexos y Estructuras* (Oficina Virtual de TRIBU-CR).
2. Catálogos nuevos o cambiados → `src/models/CatalogoHacienda.ts`.
3. Campos o versión del XML → `src/utils/HaciendaXmlGenerator.ts` y `HaciendaConfig.ts` (namespaces).
4. Reglas de cálculo → `src/utils/HaciendaCalculos.ts`.
5. Política de firma → `POLITICA_FIRMA` en `HaciendaConfig.ts` (comprobar el SHA-256 del PDF publicado).
6. Reemplazar los XSD de `tests/fixtures/xsd/v4.4` y correr `npm test`.

Nota: los XSD de `tests/fixtures` son la publicación de junio de 2025. La bitácora del 22/04/2026
agrega los códigos de referencia 13–17 y los tipos de documento 19–20, que esa copia del XSD aún no
lista; la API ya los acepta según el anexo.

---

## 🚢 Deploy (Render)

1. **Build Command:** `npm install && npm run build && npx prisma generate`
2. **Start Command:** `npm start` (aplica el esquema con `prisma db push` y arranca `dist/server.js`)
3. Variables de `.env.example`. Para producción de Hacienda: `HACIENDA_IDP_URL` del realm `rut`,
   `HACIENDA_IDP_CLIENT_ID=api-prod` y `HACIENDA_API_URL` de `/recepcion/v1/recepcion`.
4. `FIREBASE_SERVICE_ACCOUNT_JSON`: el JSON del Service Account en una sola línea.

En el plan free de Render el servicio se duerme tras 15 minutos: el primer comprobante después de
eso tarda ~1 minuto y el poller se pausa mientras duerme.

---

## 📋 Flujo de emisión

```
POS / sistema cliente ──POST /api/facturas/tiquete/emitir (API Key)──▶ Auth + límite mensual
  │
  ▼ Validación Zod (datos del negocio)
FacturacionService
  ├─ Configuración del emisor completa (actividad, ubicación, correo, llave, credenciales)
  ├─ HaciendaCalculos: montos de línea y resumen
  ├─ Consecutivo + fecha de Costa Rica + clave
  ├─ HaciendaXmlGenerator (v4.4) → HaciendaSigner (XAdES-EPES)
  ├─ Guardar (CREADO) → EnvioHaciendaService.enviar → ENVIADO / CREADO / ERROR
  └─ PDF en segundo plano → Firebase Storage
  │
  ▼ cada 5 min: HaciendaPollerService
  ├─ CREADO  → reenviar
  └─ ENVIADO → consultar → ACEPTADO (correo al cliente) / RECHAZADO
```
