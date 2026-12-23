---
title: Port Halloway
region: The Five Ports · The Ashen Reach
epithet: The common harbor, where the Reach counts its years from
emblem: Anvil-Layouts Examples/Assets/icons/icon-anchor.svg
map: Anvil-Layouts Examples/Assets/halloway-bay.svg
map-caption: Halloway Bay, with the old town on the river mouth and Lantern Rock offshore
kind: Free port, first of the Five Ports
ruler: "[[Queen Aldis]], from the Harbor Hall"
population: About 14,000, half again in the fair season
harbor-depth: 13 m
from-ashbury: 38 mi
founded: 1 Thawmoot 1 AF
charter: 14 Highsun 340 AF
burned: 12 Emberwane 1039 AF
trade:
  - Salt fish
  - Rope
  - Amber
  - Wool
  - Lamp oil
see-also: "[[Queen Aldis]] · [[The Hollow Captain]] · [[Ashweaver Matriarch]]"
---

```anvil-layouts
layout: gazetteer-entry
blocks:
  region: # Property > region
  title: # Property > title
  epithet: # Property > epithet
  lead: |
    **Port Halloway** is the oldest and largest of the Five Ports, a walled harbor town at the mouth of the river Hallow on the coast of the Ashen Reach. The coast towns founded it together as their common harbor when they swore one peace at the end of the Sundering War, and the Reach still counts its years from that day.
  body: |
    ## The town

    The old town climbs the north bank in terraces of salt-gray stone, from the fish quays at the water to the Harbor Hall at the top, where the queen keeps her court in the trading season. The new town across the river burned in the Ashen Fire and was rebuilt in brick; its streets run straight, and its people say so often.

    ## The harbor

    The bay is deep and sheltered, but the reef around Lantern Rock has taken more ships than any storm. The lighthouse on the Rock has been lit every night since it was raised, and the Lantern Rite each autumn carries a flame from the Harbor Hall to the Rock by boat.

    ## Trade

    Salt fish and rope go out; amber, wool and lamp oil come in. The Harbor Fair every third year fills the quays with stalls from all five ports, and the charter that governs their trade is read aloud from the Hall steps on its first morning.
  map_caption: # Property > map-caption
  kind: # Property > kind
  ruler: # Property > ruler
  population: # Property > population
  harbor_depth: # Property > harbor-depth
  from_ashbury: # Property > from-ashbury
  founded: # Property > founded
  charter: # Property > charter
  burned: # Property > burned
  trade: # Property > trade
  see_also: # Property > see-also
```

## About this sample

**Gazetteer Entry** puts the article on parchment in a gilded frame, with a fact box beside it. The fact rows share one saved style, *Reach fact row*, with the label beside the value, and the bands between them another, *Reach band*.

- **Harbor depth** and **From Ashbury** are lengths: with Anvil-Landmarks the layout shows them in feet and kilometers, whatever unit the note uses.
- **Founded**, **Charter** and **Burned** are dates: with Anvil-Chronicles they show in the vault's default calendar.
- **Trade** is a list, drawn as one pill per item.
- The map is a picture property, toned toward sepia by the block.
