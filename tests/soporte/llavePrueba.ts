/**
 * Llave criptográfica de PRUEBA (.p12 autofirmado, RSA 2048) generada al vuelo con node-forge.
 * Sirve para probar la firma sin la llave real de un contribuyente.
 */
import * as forge from 'node-forge';

export const PIN_PRUEBA = 'PinDePrueba1234';

export function crearP12Prueba(): Buffer {
    const llaves = forge.pki.rsa.generateKeyPair(2048);
    const certificado = forge.pki.createCertificate();
    certificado.publicKey = llaves.publicKey;
    certificado.serialNumber = '01';
    certificado.validity.notBefore = new Date('2026-01-01T00:00:00Z');
    certificado.validity.notAfter = new Date('2030-01-01T00:00:00Z');
    const nombre = [{ name: 'commonName', value: 'EMISOR DE PRUEBA' }, { name: 'countryName', value: 'CR' }];
    certificado.setSubject(nombre);
    certificado.setIssuer(nombre);
    certificado.sign(llaves.privateKey, forge.md.sha256.create());
    const p12 = forge.pkcs12.toPkcs12Asn1(llaves.privateKey, [certificado], PIN_PRUEBA, { algorithm: '3des' });
    return Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary');
}
