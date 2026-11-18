/**
 * Firma XAdES-EPES: se firma un tiquete con una llave de prueba y se verifica que
 * (1) pase el XSD oficial con la firma, (2) la firma sea válida y detecte alteraciones y
 * (3) tenga la estructura del ejemplo del Anexo 2 (política v4.4 con SHA-256, exc-c14n,
 * referencia r-id-1 y DataObjectFormat).
 */
import * as xmldom from '@xmldom/xmldom';
import * as XAdES from 'xadesjs';
import { POLITICA_FIRMA } from '../../src/utils/HaciendaConfig';
import { calcularComprobante } from '../../src/utils/HaciendaCalculos';
import { momentoCostaRica } from '../../src/utils/HaciendaFechas';
import { HaciendaSigner } from '../../src/utils/HaciendaSigner';
import { HaciendaUtils } from '../../src/utils/HaciendaUtils';
import { HaciendaXmlGenerator } from '../../src/utils/HaciendaXmlGenerator';
import { emisorPrueba, ventaTiquete } from '../soporte/datosPrueba';
import { crearP12Prueba, PIN_PRUEBA } from '../soporte/llavePrueba';
import { hayXmllint, validarContraXsd } from '../soporte/validarXsd';

jest.setTimeout(60_000);

let xmlFirmado = '';

beforeAll(async () => {
    const momento = momentoCostaRica();
    const consecutivo = HaciendaUtils.generarConsecutivo(1, 1, '04', 1);
    const xml = HaciendaXmlGenerator.generarComprobanteXML({
        tipo: '04',
        entrada: ventaTiquete,
        calculado: calcularComprobante(ventaTiquete),
        emisor: emisorPrueba,
        clave: HaciendaUtils.generarClave(emisorPrueba.identificacion, consecutivo, momento.ddmmyy),
        consecutivo,
        fechaEmision: momento.fechaEmision,
    });
    // El PIN en texto plano lo acepta decrypt() (compatibilidad); en la base va cifrado.
    xmlFirmado = await HaciendaSigner.firmarXML(xml, crearP12Prueba(), PIN_PRUEBA);
});

/** true si la firma es válida; un digest que no cuadra (xadesjs lanza error) cuenta como inválida. */
async function verificar(xml: string): Promise<boolean> {
    const documento = XAdES.Parse(xml);
    const nodo = documento.getElementsByTagNameNS('http://www.w3.org/2000/09/xmldsig#', 'Signature')[0];
    const firma = new XAdES.SignedXml(documento);
    firma.LoadXml(nodo);
    try {
        return await firma.Verify();
    } catch {
        return false;
    }
}

(hayXmllint() ? it : it.skip)('el tiquete firmado pasa el XSD oficial v4.4 (con ds:Signature)', () => {
    expect(validarContraXsd(xmlFirmado, '04')).toBe('');
});

it('la firma es válida y una alteración del monto la invalida', async () => {
    expect(await verificar(xmlFirmado)).toBe(true);
    const alterado = xmlFirmado.replace(/<TotalComprobante>[^<]+</, '<TotalComprobante>1.00000<');
    expect(await verificar(alterado)).toBe(false);
});

it('sigue el ejemplo del Anexo 2: política v4.4, exc-c14n, r-id-1 y DataObjectFormat', () => {
    const doc = new xmldom.DOMParser().parseFromString(xmlFirmado, 'text/xml');
    const xades = 'http://uri.etsi.org/01903/v1.3.2#';
    const ds = 'http://www.w3.org/2000/09/xmldsig#';
    const texto = (ns: string, nombre: string) => doc.getElementsByTagNameNS(ns, nombre)[0]?.textContent;

    expect(texto(xades, 'Identifier')).toBe(POLITICA_FIRMA.url);
    const hashPolitica = doc.getElementsByTagNameNS(xades, 'SigPolicyHash')[0];
    expect(hashPolitica.getElementsByTagNameNS(ds, 'DigestValue')[0].textContent).toBe(POLITICA_FIRMA.digestSha256);
    expect(hashPolitica.getElementsByTagNameNS(ds, 'DigestMethod')[0].getAttribute('Algorithm')).toBe('http://www.w3.org/2001/04/xmlenc#sha256');
    expect(doc.getElementsByTagNameNS(ds, 'CanonicalizationMethod')[0].getAttribute('Algorithm')).toBe('http://www.w3.org/2001/10/xml-exc-c14n#');
    const referencia = doc.getElementsByTagNameNS(ds, 'Reference')[0];
    expect(referencia.getAttribute('Id')).toBe('r-id-1');
    expect(referencia.getAttribute('URI')).toBe('');
    expect(doc.getElementsByTagNameNS(xades, 'DataObjectFormat')[0].getAttribute('ObjectReference')).toBe('#r-id-1');
    expect(texto(xades, 'SigningTime')).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    expect(doc.getElementsByTagNameNS(xades, 'SigningCertificate').length).toBe(1);
    expect(doc.getElementsByTagNameNS(ds, 'X509Certificate').length).toBeGreaterThan(0);
    // La raíz no gana atributos extra (la firma vieja agregaba wsu:Id y el XSD lo rechaza).
    expect(doc.documentElement!.hasAttribute('wsu:Id')).toBe(false);
});

it('un PIN equivocado da un mensaje claro', async () => {
    await expect(HaciendaSigner.firmarXML('<a/>', crearP12Prueba(), 'pin-malo')).rejects.toThrow(/PIN/);
});
