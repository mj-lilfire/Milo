# Licence note for the route files

Some fields in the files in this folder are taken from OpenStreetMap. That data is
**© OpenStreetMap contributors** and is made available under the
**Open Database Licence (ODbL) 1.0**: <https://www.openstreetmap.org/copyright> and
<https://opendatacommons.org/licenses/odbl/1-0/>.

Anything that shows or passes on these fields must show the credit
"© OpenStreetMap contributors". The app does so beside the terrain view, in each
"Waypoints on the terrain" list, in the page's "Sources and credits" and in the `route`
message sent to a 3D host (`attribution`).

## Which fields come from OpenStreetMap

On a waypoint:

| Field | From OpenStreetMap when |
|---|---|
| `lat`, `lon` | the waypoint has a `positionSource` whose `kind` starts with `osm` (the position of a mapped node), or a `positionDerived` with an `osmId` (a point worked out on a mapped way) |
| `positionSource` (`osmId`, `url`, `osmTimestamp`, `osmVersion`, `tags`) | its `kind` starts with `osm` |
| `positionDerived` (`osmId`, `url`, `osmTimestamp`, `basis`) | it has an `osmId`: the position was computed by this project on an OpenStreetMap way, so it is a derived work of that data |
| `positionCrossCheck` (`osmId`, `lat`, `lon`, `tags`, ...) | its `kind` starts with `osm`: a mapped object recorded beside a position that was kept |
| `positionNote`, `positionConflict` | they quote the id, tags or position of a mapped object |

On a route:

| Field | From OpenStreetMap |
|---|---|
| `routeLine.points` | always: the vertices of the named ways, in order, not resampled. A stretch in `routeLine.shared` may start or end at a cut between two vertices |
| `routeLine.made` | `ways[].tags` are the ways' own tags as read; `words`, `short` and `flying` are this project's plain words for them |
| `routeLine.shared` | says which points come from the line stored under another route (`from`), and why. The points are OpenStreetMap's, under the same licence and credit; `words` and `reason` are this project's, and quote Wikipedia (CC BY-SA 4.0). Entries are in `data/shared-stretches.json`; today Lhotse only, above Camp 3 |
| `routeLine.breaksAfter` | this project's note of where two stored ways are not joined; the ways themselves are OpenStreetMap's |
| `routeLine.osmWayIds`, `routeLine.osmRelationId`, `routeLine.source` | always |

Each of these objects carries its own `attribution` text, and the object id and timestamp
(`osmTimestamp`) of what was read. All of it was fetched on 2026-12-30 (`checkedOn`).

## What does not come from OpenStreetMap

- Listed altitudes (`altM`), sections, hazards, hours, season and oxygen notes, flags and
  `sources`: from the research notes and the pages named in `sources`.
- A waypoint with `positionStatus: "not-found"` keeps its earlier general-knowledge position.
- A `positionSource` with `kind: "wikipedia"` (Everest South Base Camp, on two routes) is a
  coordinate read on a Wikipedia page, licensed CC BY-SA 4.0; the page and revision are in
  the object.
- Three summits (Makalu, Cho Oyu, Shishapangma) stand at the point in the infobox of the
  mountain's Wikipedia article: `positionSource` with `kind: "wikipedia-infobox"`, CC BY-SA 4.0.
  Their `positionCrossCheck` is the OpenStreetMap node. Broad Peak (`kind: "earlier-point"`) keeps
  the point it had, 27 m from the figure in Wikipedia's list of highest mountains, with the node as
  its `positionCrossCheck`. The other ten stand at the node.

## The summit files

`data/summit-sources.json` holds what OpenStreetMap (ODbL: `osm`, `otherTops`) and Wikipedia
(CC BY-SA 4.0: `wikipedia`, `list`, `also`) give for each summit. `tools/build_summits.mjs` writes the
summit waypoints, `summit`, `coordsBasis` and `coordsVerified` in `data/peaks.json` from it, so
those fields carry the same two credits. `lat` and `lon` of a peak are the centre of its terrain
tile, not the summit.

## What "sourced" means here

A position with a `positionSource` is a citable mapped object or page. It is not a survey.
Several of the OpenStreetMap objects say of themselves that they were placed from a heat map,
from another terrain model or by estimate; the `note` on each records what the research and
the independent check found.

## If this data is shared

ODbL asks that a public use of the data carries the credit above, and that a database derived
from it and shared publicly is offered under ODbL as well. The route files combine
OpenStreetMap data with other material; before publishing them outside the team, have the
licence terms checked by someone qualified. This note is not legal advice.
