/**
 * Valida un XML contra los XSD oficiales v4.4 (tests/fixtures/xsd) con xmllint.
 * Para revisar la estructura antes de firmar (`firmado: false`) usa una copia temporal del
 * XSD donde ds:Signature es opcional; el XSD oficial no se modifica.
 */
import { execFileSync } from 'child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const FIXTURES = path.join(__dirname, '..', 'fixtures', 'xsd');

export const ESQUEMAS = {
    '01': 'FacturaElectronica_V4.4.xsd',
    '02': 'NotaDebitoElectronica_V4.4.xsd',
    '03': 'NotaCreditoElectronica_V4.4.xsd',
    '04': 'TiqueteElectronico_V4.4.xsd',
    mensajeReceptor: 'MensajeReceptor_V4.4.xsd',
} as const;

export function hayXmllint(): boolean {
    try {
        execFileSync('xmllint', ['--version'], { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
}

export function validarContraXsd(xml: string, esquema: keyof typeof ESQUEMAS, { firmado = true } = {}): string {
    const temporal = mkdtempSync(path.join(tmpdir(), 'xsd-'));
    mkdirSync(path.join(temporal, 'v4.4'));
    copyFileSync(path.join(FIXTURES, 'xmldsig-core-schema.xsd'), path.join(temporal, 'xmldsig-core-schema.xsd'));
    let xsd = readFileSync(path.join(FIXTURES, 'v4.4', ESQUEMAS[esquema]), 'utf8');
    if (!firmado) xsd = xsd.replace('ref="ds:Signature" minOccurs="1"', 'ref="ds:Signature" minOccurs="0"');
    // "../../xmldsig-core-schema.xsd" desde v4.4/ apunta a la raíz del directorio temporal.
    const archivoXsd = path.join(temporal, 'v4.4', 'esquema.xsd');
    writeFileSync(archivoXsd, xsd.replace('../../xmldsig-core-schema.xsd', '../xmldsig-core-schema.xsd'));
    const archivoXml = path.join(temporal, 'documento.xml');
    writeFileSync(archivoXml, xml);
    try {
        execFileSync('xmllint', ['--noout', '--nonet', '--schema', archivoXsd, archivoXml], { stdio: 'pipe' });
        return '';
    } catch (error: any) {
        return String(error.stderr ?? error.message);
    }
}
