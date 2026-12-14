---
name: Ashweaver Matriarch
level: CREATURE 12
rarity: Uncommon
alignment: NE
size: Huge
traits:
  - Beast
  - Fire
sigil: Forge-Layouts Examples/Attachments/icons/icon-spider.svg
perception: "+23; darkvision, heat sight 120 feet, tremorsense (imprecise) 60 feet"
languages: none, but understands the drumming of her brood
skills: Acrobatics +22, Athletics +24, Stealth +24, Survival +21
abilities.str: "+6"
abilities.dex: "+5"
abilities.con: "+5"
abilities.int: "-1"
abilities.wis: "+3"
abilities.cha: "+0"
interactions:
  - "**Heat Sight** The matriarch sees the warmth of living things through smoke, ash and darkness, though not through stone."
ac: "33"
saves.fort: "+25"
saves.ref: "+23"
saves.will: "+20"
saves.note: +2 circumstance to all saves while on her web
hp: "230"
immunities: fire
resistances: slashing 10
weaknesses: cold 10
defenses:
  - "**Smoldering Silk** (aura, fire) 10 feet. A creature that ends its turn in the aura takes 2d6 fire damage."
  - "**Ember Shell** ⤾ **Trigger** A creature hits the matriarch with a melee Strike. **Effect** Cinders burst from her carapace, and the attacker takes 3d6 fire damage (DC 31 basic Reflex)."
speed: 40 feet, climb 40 feet
strikes:
  - "**Melee** ⬥ **fangs** +26 (fire, reach 10 feet), **Damage** 3d10+12 piercing plus 2d6 fire and ashweaver venom"
  - "**Melee** ⬥ **leg** +26 (agile, reach 15 feet), **Damage** 2d10+12 bludgeoning"
  - "**Ranged** ⬥ **web line** +24 (range 60 feet), **Effect** the target is pulled 10 feet toward the matriarch"
spells:
  - "**Primal Innate Spells** DC 31; **5th** wall of flame; **Cantrips (6th)** spark"
actions:
  - "**Cinder Web** ⬥⬥ (fire) The matriarch flings burning silk in a 30-foot cone, dealing 6d6 fire damage (DC 32 basic Reflex). A creature that fails is also immobilized until it Escapes (DC 32). She can't use Cinder Web again for 1d4 rounds."
  - "**Ashweaver Venom** (poison) **Saving Throw** DC 32 Fortitude; **Maximum Duration** 6 rounds; **Stage 1** 2d8 poison damage and clumsy 1 (1 round); **Stage 2** 3d8 poison damage and clumsy 2 (1 round)"
  - "**Brood Call** ⬥ The matriarch drums on her web. Each of her hatchlings within 120 feet can Stride or Climb as a reaction."
source: "Creature: original, made for these examples · Sigil: drawn for these examples"
---

```forge-layouts
layout: pf2e-statblock
blocks:
  gm_notes: |
    Fights from the ceiling of her lair. Opens with Cinder Web, then drops onto whoever is stuck. Ember Shell punishes melee, so she saves her fangs for anyone already burning.
```

## About this example

Everything in the statblock comes from this note's properties, read by one layout:

- **Traits** are a list. The layout draws one pill per item, so a creature with
  one trait or ten needs no change to the layout. Rarity is styled by value:
  *Uncommon* is orange here, Rare and Unique get their own colours, and *Common* is
  hidden.
- **Ability modifiers and saves** use dotted names, `abilities.str` and
  `saves.fort`, which stay editable in the Properties panel. The layout would read
  the same names from a group (`saves:` with `fort:` under it) just as well.
- **Strikes, defenses and actions** are lists too, one line each. A creature with
  ten strikes needs no changes to the layout.
- **GM notes** is the one block typed in the note itself: point at the statblock
  and press **Fill in** to edit it in a form.
- There is no `art` property, so the portrait is left out entirely.

The creature is original, written for this example in the style of a Pathfinder
Second Edition statblock.
