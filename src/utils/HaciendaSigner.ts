/**
 * Firma XAdES-EPES de los comprobantes (Anexo 2 de la versión 4.4).
 *
 * Sigue el ejemplo oficial del anexo: firma ENVELOPED con RSA-SHA256, canonicalización
 * exclusiva (exc-c14n), referencia "r-id-1" al documento, SignedProperties firmadas con
 * SigningTime, SigningCertificate, la política de Hacienda (xades:Identifier + digest SHA-256)
 * y DataObjectFormat apuntando a #r-id-1, y el certificado en KeyInfo.
 * La firma la arma xadesjs (PeculiarVentures); aquí solo se configura.
 */
import { webcrypto } from 'crypto';
import * as forge from 'node-forge';
import * as xmldom from '@xmldom/xmldom';
import xpath from 'xpath';
import * as XAdES from 'xadesjs';
import { decrypt } from './encryptionService';
import { POLITICA_FIRMA } from './HaciendaConfig';

const ALGORITMO = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const EXC_C14N = 'http://www.w3.org/2001/10/xml-exc-c14n#';

let dependenciasListas = false;
function prepararDependencias() {
    if (dependenciasListas) return;
    XAdES.setNodeDependencies({
        XMLSerializer: xmldom.XMLSerializer,
        DOMParser: xmldom.DOMParser,
        DOMImplementation: xmldom.DOMImplementation,
        xpath,
    } as any);
    XAdES.Application.setEngine('NodeJS', webcrypto as unknown as Crypto);
    dependenciasListas = true;
}

/**
 * Llave privada (PKCS#8 DER) y certificado (base64 DER) de la llave criptográfica .p12.
 * Si el .p12 trae la cadena de certificados, se usa el que corresponde a la llave.
 */
export function extraerLlaves(p12: Buffer, pin: string): { llavePkcs8: Buffer; certificado: string } {
    let archivo: forge.pkcs12.Pkcs12Pfx;
    try {
        archivo = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.createBuffer(p12.toString('binary'))), false, pin);
    } catch {
        throw new Error('No se pudo abrir la llave criptográfica (.p12): revise el PIN');
    }
    const bolsas = (tipo: string) => archivo.getBags({ bagType: tipo })[tipo] ?? [];
    const llave = [...bolsas(forge.pki.oids.pkcs8ShroudedKeyBag), ...bolsas(forge.pki.oids.keyBag)][0]?.key as forge.pki.rsa.PrivateKey | undefined;
    if (!llave) throw new Error('La llave criptográfica (.p12) no trae una llave privada');

    const certificados = bolsas(forge.pki.oids.certBag).map((bolsa) => bolsa.cert).filter(Boolean) as forge.pki.Certificate[];
    const propio = certificados.find((cert) => (cert.publicKey as forge.pki.rsa.PublicKey).n.equals(llave.n));
    if (!propio) throw new Error('La llave criptográfica (.p12) no trae el certificado de la llave privada');

    const der = (asn1: forge.asn1.Asn1) => Buffer.from(forge.asn1.toDer(asn1).getBytes(), 'binary');
    return {
        llavePkcs8: der(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(llave))),
        certificado: der(forge.pki.certificateToAsn1(propio)).toString('base64'),
    };
}

export class HaciendaSigner {

    /**
     * Devuelve el XML firmado (texto). Para el API de recepción de Hacienda se envía en base64.
     * `pinCifrado` viene cifrado de la base (AES-256-GCM) y se descifra aquí.
     */
    static async firmarXML(xml: string, p12Data: Uint8Array | Buffer, pinCifrado: string): Promise<string> {
        prepararDependencias();
        const { llavePkcs8, certificado } = extraerLlaves(Buffer.from(p12Data), decrypt(pinCifrado));
        // Tipos: la llave de webcrypto de Node se pasa a xadesjs, que usa los tipos DOM.
        const llave = (await webcrypto.subtle.importKey('pkcs8', new Uint8Array(llavePkcs8), ALGORITMO, false, ['sign'])) as unknown as CryptoKey;

        const documento = XAdES.Parse(xml);
        const firma = new XAdES.SignedXml();
        firma.XmlSignature.SignedInfo.CanonicalizationMethod.Algorithm = EXC_C14N;

        const formato = new XAdES.xml.DataObjectFormat();
        formato.ObjectReference = '#r-id-1';
        formato.MimeType = 'application/octet-stream';
        firma.SignedProperties.SignedDataObjectProperties.DataObjectFormats.Add(formato);

        await firma.Sign(ALGORITMO, llave, documento, {
            references: [{ id: 'r-id-1', uri: '', hash: 'SHA-256', transforms: ['enveloped', 'exc-c14n'] }],
            x509: [certificado],
            signingCertificate: { certificate: certificado, digestAlgorithm: 'SHA-256' },
            signingTime: { format: 'isoUtcDateTime' },
            policy: {
                hash: 'SHA-256',
                identifier: { value: POLITICA_FIRMA.url },
                digestValue: POLITICA_FIRMA.digestSha256,
            },
        });

        documento.documentElement.appendChild(firma.GetXml()!);
        return new xmldom.XMLSerializer().serializeToString(documento as unknown as xmldom.Node);
    }
}
