import { Request, Response } from 'express';
import * as Catalogos from '../models/CatalogoHacienda';

export class CatalogoController {
    /**
     * GET /api/catalogos — catálogos oficiales v4.4 ({ código: descripción }) para los clientes.
     */
    static getCatalogos(_req: Request, res: Response) {
        return res.json({
            version: '4.4',
            TiposIdentificacion: Catalogos.TiposIdentificacion,
            CondicionesVenta: Catalogos.CondicionesVenta,
            MediosPago: Catalogos.MediosPago,
            CodigosImpuesto: Catalogos.CodigosImpuesto,
            TarifasIVA: Catalogos.TarifasIVA,
            CodigosDescuento: Catalogos.CodigosDescuento,
            CodigosReferencia: Catalogos.CodigosReferencia,
            TiposDocumentoReferencia: Catalogos.TiposDocumentoReferencia,
            TiposCodigoComercial: Catalogos.TiposCodigoComercial,
            UnidadesMedida: Catalogos.UnidadesMedida,
        });
    }
}
