"use strict";
const { PDFName, PDFString, AFRelationship } = require("./vendor/pdf-lib.min");
module.exports = async function (d, xml, icc) {
  const c = d.context,
    N = PDFName.of;
  const id = require("./vendor/pdf-lib.min").PDFHexString.of(
    require("node:crypto").randomBytes(16).toString("hex"),
  );
  c.trailerInfo.ID = c.obj([id, id]);
  await d.attach(xml, "factur-x.xml", {
    mimeType: "text/xml",
    description: "Factur-X EN 16931",
    afRelationship: AFRelationship.Alternative,
    creationDate: new Date(),
    modificationDate: new Date(),
  });
  const profile = c.register(c.stream(icc, { N: 3 }));
  const intent = c.register(
    c.obj({
      Type: "OutputIntent",
      S: "GTS_PDFA1",
      OutputConditionIdentifier: PDFString.of("sRGB"),
      DestOutputProfile: profile,
    }),
  );
  d.catalog.set(N("OutputIntents"), c.obj([intent]));
  const ns = "urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#";
  const attrs = {
    DocumentFileName: "factur-x.xml",
    DocumentType: "INVOICE",
    Version: "1.0",
    ConformanceLevel: "EN 16931",
  };
  const props = Object.keys(attrs)
    .map(
      (k) =>
        '<rdf:li rdf:parseType="Resource"><pdfaProperty:name>' +
        k +
        "</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>" +
        k +
        "</pdfaProperty:description></rdf:li>",
    )
    .join("");
  const fx = Object.entries(attrs)
    .map(([k, v]) => "<fx:" + k + ">" + v + "</fx:" + k + ">")
    .join("");
  const xmp = `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" pdfaid:part="3" pdfaid:conformance="B"/><rdf:Description rdf:about="" xmlns:fx="${ns}">${fx}</rdf:Description><rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#"><pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource"><pdfaSchema:schema>Factur-X</pdfaSchema:schema><pdfaSchema:namespaceURI>${ns}</pdfaSchema:namespaceURI><pdfaSchema:prefix>fx</pdfaSchema:prefix><pdfaSchema:property><rdf:Seq>${props}</rdf:Seq></pdfaSchema:property></rdf:li></rdf:Bag></pdfaExtension:schemas></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
  d.catalog.set(
    N("Metadata"),
    c.register(
      c.stream(Buffer.from(xmp), { Type: "Metadata", Subtype: "XML" }),
    ),
  );
  delete c.trailerInfo.Info;
};
