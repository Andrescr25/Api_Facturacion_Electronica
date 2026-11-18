import { useState } from 'react';
import { ChevronRight, Server } from 'lucide-react';
import styles from './ApiDocs.module.css';

interface Endpoint {
    method: 'POST' | 'GET' | 'DELETE';
    path: string;
    description: string;
    params?: { name: string; type: string; required: boolean; description: string }[];
    requestBody?: string;
    responseBody?: string;
}

const endpoints: Endpoint[] = [
    {
        method: 'POST',
        path: '/api/facturas/emitir',
        description: 'Emitir una Factura Electrónica (01), versión 4.4. Envíe solo los datos del negocio: la API calcula la base sin IVA, el impuesto, los totales y el desglose. Con "preciosIncluyenImpuesto": true los precios y descuentos se envían con IVA incluido (precio de etiqueta).',
        params: [],
        requestBody: `{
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
}`,
        responseBody: `{
  "message": "Hacienda recibió el comprobante; su resolución llega en unos minutos",
  "data": {
    "documentoId": "uuid",
    "clave": "50618112600310165432100100001010000000001112345678",
    "consecutivo": "00100001010000000001",
    "estado": "ENVIADO"
  }
}
// estado: ENVIADO (Hacienda lo recibió), CREADO (Hacienda no respondió: se reenvía solo)
// o ERROR (Hacienda no lo admitió; detalle en el historial). La resolución final
// (ACEPTADO / RECHAZADO) se consulta en GET /api/facturas/estado/:clave.`,
    },
    {
        method: 'POST',
        path: '/api/facturas/tiquete/emitir',
        description: 'Emitir un Tiquete Electrónico (04) para consumidor final: el receptor es opcional. Con más de un medio de pago, cada uno lleva su monto.',
        params: [],
        requestBody: `{
  "factura": {
    "sucursal": 1,
    "caja": 1,
    "condicionVenta": "01",
    "preciosIncluyenImpuesto": true,
    "lineas": [
      {
        "codigoCabys": "4321500000100",
        "cantidad": 1,
        "unidadMedida": "Unid",
        "detalle": "Consumo en restaurante",
        "precioUnitario": 11300,
        "codigoTarifaIVA": "08"
      }
    ],
    "mediosPago": [
      { "tipo": "01", "monto": 5000 },
      { "tipo": "06", "monto": 6300 }
    ]
  }
}`,
        responseBody: `{
  "message": "Hacienda recibió el comprobante; su resolución llega en unos minutos",
  "data": { "clave": "…", "consecutivo": "…", "estado": "ENVIADO" }
}`
    },
    {
        method: 'POST',
        path: '/api/facturas/nota-credito/emitir',
        description: 'Emitir una Nota de Crédito (03) para anular o corregir un comprobante. Requiere "referencias" con la clave del comprobante original (códigos de la nota 9: 01 anula, 02 corrige monto, 06 devolución, 13–16 por error material).',
        params: [],
        requestBody: `{
  "factura": {
    "sucursal": 1,
    "caja": 1,
    "condicionVenta": "01",
    "preciosIncluyenImpuesto": true,
    "receptor": { "nombre": "Empresa Receptora SA", "tipoIdentificacion": "02", "identificacion": "3101654321" },
    "lineas": [ /* las mismas líneas que se anulan o corrigen */ ],
    "mediosPago": [{ "tipo": "01" }],
    "referencias": [
      {
        "tipoDocumento": "01",
        "numero": "50618112600310165432100100001010000000001112345678",
        "fechaEmision": "2026-11-18T10:00:00-06:00",
        "codigo": "01",
        "razon": "Anulación por devolución de mercadería"
      }
    ]
  }
}`,
    },
    {
        method: 'POST',
        path: '/api/facturas/nota-debito/emitir',
        description: 'Emitir una Nota de Debito Electronica (Tipo 02) para cobrar montos adicionales',
        params: [],
        requestBody: `// Requiere el array "referencias" apuntando a la Factura/Tiquete original
{
  "factura": {
    ... // sucursal, caja, receptor, lineas (el cargo adicional), mediosPago
    "referencias": [
      {
        "tipoDocumento": "01",
        "numero": "50618112600310165432100100001010000000001112345678",
        "fechaEmision": "2026-11-18T10:00:00-06:00",
        "codigo": "02", // 02: Corrige monto, 04: Referencia a otro documento
        "razon": "Cobro adicional por flete no incluido"
      }
    ]
  }
}`,
    },
    {
        method: 'GET',
        path: '/api/facturas/:clave/pdf',
        description: 'Descargar el PDF de un comprobante emitido',
        params: [
            { name: 'clave', type: 'string', required: true, description: 'Clave numerica de 50 digitos del comprobante' },
        ],
        responseBody: `// Retorna el archivo PDF como descarga directa
// Content-Type: application/pdf
// Content-Disposition: attachment; filename="Factura_<clave>.pdf"`,
    },
    {
        method: 'GET',
        path: '/health',
        description: 'Verificar el estado del servicio',
        responseBody: `{
  "status": "ok",
  "timestamp": "2026-02-26T22:00:00.000Z"
}`,
    },
];

function MethodBadge({ method }: { method: string }) {
    const cls = method === 'POST' ? styles.methodPost : method === 'GET' ? styles.methodGet : styles.methodDelete;
    return <span className={`${styles.methodBadge} ${cls}`}>{method}</span>;
}

function EndpointItem({ ep }: { ep: Endpoint }) {
    const [open, setOpen] = useState(false);

    return (
        <div className={styles.endpointCard}>
            <div className={styles.endpointHeader} onClick={() => setOpen(!open)}>
                <MethodBadge method={ep.method} />
                <span className={styles.endpointPath}>{ep.path}</span>
                <span className={styles.endpointDesc}>{ep.description}</span>
                <ChevronRight size={16} className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} />
            </div>

            {open && (
                <div className={styles.endpointBody}>
                    {ep.params && ep.params.length > 0 && (
                        <>
                            <span className={styles.fieldTitle}>Parametros</span>
                            <table className={styles.paramTable}>
                                <thead>
                                    <tr>
                                        <th>Nombre</th>
                                        <th>Tipo</th>
                                        <th>Requerido</th>
                                        <th>Descripcion</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {ep.params.map((p) => (
                                        <tr key={p.name}>
                                            <td className={styles.paramName}>{p.name}</td>
                                            <td className={styles.paramType}>{p.type}</td>
                                            <td>{p.required ? <span className={styles.required}>Si</span> : 'No'}</td>
                                            <td>{p.description}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </>
                    )}

                    {ep.requestBody && (
                        <>
                            <span className={styles.fieldTitle}>Request Body</span>
                            <div className={styles.codeBlock}>
                                <pre>{ep.requestBody}</pre>
                            </div>
                        </>
                    )}

                    {ep.responseBody && (
                        <>
                            <span className={styles.fieldTitle}>Response</span>
                            <div className={styles.codeBlock}>
                                <pre>{ep.responseBody}</pre>
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

export default function ApiDocs() {
    return (
        <div className={styles.docs}>
            <p className={styles.intro}>
                Referencia completa de los endpoints disponibles en la API de Facturacion Electronica.
                Todos los endpoints requieren autenticacion mediante API Key en el header Authorization.
            </p>

            <div className={styles.baseUrl}>
                <Server size={18} style={{ color: 'var(--text-muted)' }} />
                <span className={styles.baseUrlLabel}>Base URL</span>
                <span className={styles.baseUrlValue}>https://api-facturacion-electronica.onrender.com</span>
            </div>

            {endpoints.map((ep) => (
                <EndpointItem key={`${ep.method}-${ep.path}`} ep={ep} />
            ))}
        </div>
    );
}
