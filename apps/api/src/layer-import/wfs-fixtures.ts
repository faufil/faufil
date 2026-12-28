// What the WFS servers of the tests answer. The 1.0.0 document follows the
// capabilities of the ONF flow of Carmen (MapServer 7.0.0), which offers no GeoJSON.

export const WFS_1_0_CAPABILITIES = `<?xml version="1.0" encoding="UTF-8"?>
<WFS_Capabilities version="1.0.0" xmlns="http://www.opengis.net/wfs">
<Service><Name>MapServer WFS</Name><Title>ONF</Title></Service>
<Capability><Request>
<GetCapabilities><DCPType><HTTP><Get onlineResource="http://x/wfs?"/></HTTP></DCPType></GetCapabilities>
<GetFeature><ResultFormat><GML2/><SHAPE/><MIDMIF/><KML/></ResultFormat><DCPType><HTTP><Get onlineResource="http://x/wfs?"/></HTTP></DCPType></GetFeature>
</Request></Capability>
<FeatureTypeList>
<FeatureType><Name>PRS_FR</Name><Title>Points de Rencontre des Secours</Title><SRS>EPSG:2154</SRS></FeatureType>
<FeatureType><Name>FOR_PUBL_FR</Name><Title>Forêts publiques &amp; domaniales</Title><SRS>EPSG:2154</SRS></FeatureType>
</FeatureTypeList>
</WFS_Capabilities>`

export const WFS_2_0_CAPABILITIES = `<?xml version="1.0" encoding="UTF-8"?>
<wfs:WFS_Capabilities version="2.0.0" xmlns:wfs="http://www.opengis.net/wfs/2.0" xmlns:ows="http://www.opengis.net/ows/1.1">
<ows:OperationsMetadata>
<ows:Operation name="GetCapabilities"><ows:Parameter name="AcceptVersions"><ows:AllowedValues><ows:Value>2.0.0</ows:Value></ows:AllowedValues></ows:Parameter></ows:Operation>
<ows:Operation name="GetFeature">
<ows:Parameter name="outputFormat"><ows:AllowedValues><ows:Value>application/gml+xml; version=3.2</ows:Value><ows:Value>application/json</ows:Value></ows:AllowedValues></ows:Parameter>
</ows:Operation>
</ows:OperationsMetadata>
<wfs:FeatureTypeList>
<wfs:FeatureType><wfs:Name>ns:points</wfs:Name><wfs:Title>Points</wfs:Title><wfs:DefaultCRS>urn:ogc:def:crs:EPSG::4326</wfs:DefaultCRS></wfs:FeatureType>
</wfs:FeatureTypeList>
</wfs:WFS_Capabilities>`

export const SERVICE_EXCEPTION = `<?xml version="1.0" encoding="UTF-8"?>
<ServiceExceptionReport version="1.2.0"><ServiceException code="InvalidParameterValue" locator="typename">msWFSGetFeature(): WFS server error. TYPENAME 'NOPE' doesn't exist in this server.</ServiceException></ServiceExceptionReport>`

// GML 2 of two points in Lambert 93 around Paris, as MapServer writes it.
export const GML_2_POINTS = `<?xml version='1.0' encoding="UTF-8" ?>
<wfs:FeatureCollection xmlns:ms="http://mapserver.gis.umn.edu/mapserver" xmlns:gml="http://www.opengis.net/gml" xmlns:wfs="http://www.opengis.net/wfs">
<gml:boundedBy><gml:Box srsName="EPSG:2154"><gml:coordinates>652000,6862000 652100,6862100</gml:coordinates></gml:Box></gml:boundedBy>
<gml:featureMember><ms:PRS_FR><ms:NOM>Carrefour A</ms:NOM><ms:msGeometry><gml:Point srsName="EPSG:2154"><gml:coordinates>652000,6862000</gml:coordinates></gml:Point></ms:msGeometry></ms:PRS_FR></gml:featureMember>
<gml:featureMember><ms:PRS_FR><ms:NOM>Carrefour B</ms:NOM><ms:msGeometry><gml:Point srsName="EPSG:2154"><gml:coordinates>652100,6862100</gml:coordinates></gml:Point></ms:msGeometry></ms:PRS_FR></gml:featureMember>
</wfs:FeatureCollection>`
