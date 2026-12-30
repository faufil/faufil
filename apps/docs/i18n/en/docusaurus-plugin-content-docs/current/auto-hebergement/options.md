---
sidebar_position: 10
title: Options
icon: layers
description: "Add routing, address search and your own map tiles."
pastilles: [Auto-hébergement]
---

# Options

These services are not started by default.

## Prepare the area {#préparer-la-zone}

Routes and the "Streets" base map served by the instance start from the same
OpenStreetMap extract, cut to the area of your Operations. Run the commands on the
server, from the repository folder.

1. Install the two cutting tools (Debian 12 or Ubuntu 24.04):

   ```bash
   sudo apt install osmium-tool tilemaker
   ```

   Cutting needs about 2 GB of free memory, whatever the size of the extract.

2. Download an extract that covers the area, a region or a country from
   [download.geofabrik.de](https://download.geofabrik.de/). For Monaco:

   ```bash
   curl -LO https://download.geofabrik.de/europe/monaco-latest.osm.pbf
   ```

3. Cut the area. The four bounds are in decimal degrees, west, south, east, north:

   ```bash
   bash scripts/prepare-offgrid-box.sh \
     --source monaco-latest.osm.pbf \
     --west 7.40 --south 43.72 --east 7.44 --north 43.76
   ```

   The script writes the cut extract (`operation-area.osm.pbf`) and the tiles
   (`tiles.mbtiles`) to `offgrid-box-data/`. Running it again with the same arguments
   does nothing.

4. Add to `deploy/.env` (replace `app.example.org` with the address of Faufil
   Coordination, and the bounds with those of step 3):

   ```bash
   COMPOSE_PROFILES=ors,tileserver
   ORS_BASE_URL=http://ors:8082/ors
   ORS_COVERAGE_EXTENT=7.40,43.72,7.44,43.76
   FAUFIL_MAP_STYLE_URL=https://app.example.org/tiles/styles/basic-preview/style.json
   ```

   Keep only `ors` or only `tileserver` in `COMPOSE_PROFILES` if you want one of the
   two services, with its variables.

5. Start the services:

   ```bash
   ./deploy/faufil start
   ```

## Routing (openrouteservice) {#calcul-ditinéraire-openrouteservice}

Computes car, truck and walking routes in the prepared area. After
`./deploy/faufil start`, copy the extract into the service and restart it:

```bash
docker cp offgrid-box-data/operation-area.osm.pbf faufil-ors-1:/home/ors/files/operation-area.osm.pbf
docker restart faufil-ors-1
```

On first start, the service builds its graph, longer for a large area. Check that it
is ready, then that it computes a route (two points in the area, longitude then
latitude):

```bash
docker exec faufil-api-1 node -e "fetch('http://ors:8082/ors/v2/health').then(r => r.text()).then(console.log)"
docker exec faufil-api-1 node -e "fetch('http://ors:8082/ors/v2/directions/driving-car?start=7.4197,43.7311&end=7.4280,43.7396').then(r => r.json()).then(j => console.log(j.features[0].properties.summary))"
```

The first command answers `{"status":"ready"}`, the second the distance in meters and
the duration in seconds. The graph stays in the `faufil_ors_data` volume. For a new
area, redo steps 3 and 4 of "Prepare the area", copy the extract again, then delete
the old graph and restart:

```bash
docker exec faufil-ors-1 sh -c 'rm -rf /home/ors/graphs/*'
./deploy/faufil start
docker restart faufil-ors-1
```

Plan for memory: 6 GB for a region-sized extract, more for a country. Outside the
area, Faufil answers "route unavailable" without breaking anything.

## Address search (Photon) {#recherche-dadresse-photon}

Not packaged for self-hosting yet. Photon needs a prebuilt index (about 180 GB for the
planet, much less for one country). While `GEOCODER_BASE_URL` is empty, place search
simply answers "no results".

## Base map served by the instance {#fond-de-carte-servi-par-linstance}

By default, maps come from public providers. With the `tileserver` profile, Caddy
serves the tiles of the prepared area under `https://<Faufil Coordination
address>/tiles/`, over HTTPS, with no other domain name. The style to put in
`FAUFIL_MAP_STYLE_URL` is `/tiles/styles/basic-preview/style.json` at that address.
Check that it answers:

```bash
curl -s https://app.example.org/tiles/styles.json
```

Only the "Streets" base map comes from your server, and only in the prepared area. The
other base maps stay third-party. On a coast, the sea is drawn like land.

When `FAUFIL_MAP_STYLE_URL` is set, "Streets" becomes the default base map in both apps.
A base map chosen by hand stays chosen. The other base maps are marked "Online" in the
picker. If one of them fails to load, the map shows "Streets" with the message
"Basemap unavailable, showing Streets".

## 3D map terrain served by the instance {#relief-de-la-carte-3d-servi-par-linstance}

By default, the terrain of the Faufil Coordination 3D map comes from Mapterhorn, an online
service. The `tileserver` profile can serve it itself, including on a box with no
internet.

1. Install `pmtiles`: download the archive for your system from
   [github.com/protomaps/go-pmtiles/releases](https://github.com/protomaps/go-pmtiles/releases),
   unpack it and put the `pmtiles` file in `/usr/local/bin`.

2. Add `--relief` to the command of step 3 of "Prepare the area":

   ```bash
   bash scripts/prepare-offgrid-box.sh \
     --source monaco-latest.osm.pbf \
     --west 7.40 --south 43.72 --east 7.44 --north 43.76 \
     --relief
   ```

   The script downloads the area's terrain from Mapterhorn, up to zoom 15, and writes it
   to `offgrid-box-data/relief.pmtiles`. Expect 3.6 GB for a mountain département such as
   Hautes-Alpes, 70 MB for a square 16 km across. Run again with the same arguments,
   the script does nothing. Base map tiles already prepared are not made again.

3. Add to `deploy/.env`:

   ```bash
   FAUFIL_TERRAIN_URL=https://app.example.org/tiles/data/relief/{z}/{x}/{y}.webp
   ```

4. Restart Faufil, then the tile service, which reads its new configuration at start:

   ```bash
   ./deploy/faufil start
   docker restart faufil-tileserver-1
   ```

Outside the prepared area, the 3D map stays flat. The "© Mapterhorn" credit stays
shown: the data is the same.

To remove 3D, set `FAUFIL_TERRAIN_URL=off`. The **3D** button disappears from the map,
and the **3D** box from the phone's map settings, even on a workstation that had chosen it.

## Meshtastic trackers {#balises-meshtastic}

**Private** mode needs no service: reception goes through a Faufil Coordination workstation linked
to a tracker over USB. **Public** mode (listening to a public Meshtastic MQTT server)
is not wired up yet.
