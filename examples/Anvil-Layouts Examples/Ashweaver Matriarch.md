---
title: Ashweaver Matriarch
level: CREATURE 12
rarity: Uncommon
size: Huge
traits:
  - Beast
  - Fire
perception: "+23; darkvision, heat sight 120 feet, tremorsense (imprecise) 60 feet"
languages: none, but she understands the drumming of her brood
skills: Acrobatics +22, Athletics +24, Stealth +24, Survival +21, Cinder Marsh Lore +20
attributes.str: "+6"
attributes.dex: "+5"
attributes.con: "+5"
attributes.int: "-1"
attributes.wis: "+3"
attributes.cha: "+0"
interactions:
  - "**Heat Sight** The matriarch sees the warmth of living things through smoke, ash and darkness, though not through stone."
ac: "33"
saves.fort: "+25"
saves.ref: "+23"
saves.will: "+20"
saves.note: +2 circumstance to all saves while on her web
hp: "230"
immunities: fire
weaknesses: cold 10
resistances: slashing 10
defenses:
  - "**Smoldering Silk** (aura, fire) 10 feet. A creature that ends its turn in the aura takes 2d6 fire damage."
  - "**Ember Shell** ⤾ **Trigger** A creature hits the matriarch with a melee Strike. **Effect** Cinders burst from her carapace, and the attacker takes 3d6 fire damage (DC 31 basic Reflex save)."
speed: 40 feet, climb 40 feet
strikes:
  - "**Melee** ◆ fangs +26 (fire, reach 10 feet), **Damage** 3d10+12 piercing plus 2d6 fire and ashweaver venom"
  - "**Melee** ◆ leg +26 (agile, reach 15 feet), **Damage** 2d10+12 bludgeoning"
  - "**Ranged** ◆ web line +24 (range 60 feet), **Effect** the target is pulled 10 feet toward the matriarch"
spells:
  - "**Primal Innate Spells** DC 31, attack +23; **5th** wall of fire; **Cantrips (6th)** ignition"
actions:
  - "**Cinder Web** ◆◆ (fire) The matriarch flings burning silk in a 30-foot cone, dealing 6d6 fire damage (DC 32 basic Reflex save). A creature that fails is also immobilized until it Escapes (DC 32). She can't use Cinder Web again for 1d4 rounds."
  - "**Ashweaver Venom** (poison) **Saving Throw** DC 32 Fortitude; **Maximum Duration** 6 rounds; **Stage 1** 2d8 poison damage and clumsy 1 (1 round); **Stage 2** 3d8 poison damage and clumsy 2 (1 round)"
  - "**Brood Call** ◆ (auditory) The matriarch drums on her web. Each of her hatchlings within 120 feet can Stride or Climb as a reaction."
source: "Creature: original, made for these samples, for Pathfinder Second Edition (Remaster)"
---

```anvil-layouts
layout: pf2e-statblock
blocks:
  name: # Property > title
  level: # Property > level
  rarity: # Property > rarity
  size: # Property > size
  trait: # Property > traits
  perception: # Property > perception
  languages: # Property > languages
  skills: # Property > skills
  interaction: # Property > interactions
  ac: # Property > ac
  hp: # Property > hp
  immunities: # Property > immunities
  weaknesses: # Property > weaknesses
  resistances: # Property > resistances
  defense: # Property > defenses
  speed: # Property > speed
  strike: # Property > strikes
  spell: # Property > spells
  action: # Property > actions
  gm_notes: |
    She nests in the burned reed beds of the Cinder Marsh, where the ground still smokes. She fights from the ceiling of her lair: Cinder Web first, then she drops onto whoever is stuck. Ember Shell punishes melee, so she saves her fangs for anyone already burning.
  source: # Property > source
```

## About this sample

Everything in the statblock comes from this note's properties, read by **PF2e Statblock**, the same layout as [[Queen Aldis]]. Strikes, defenses, spells and actions are lists, drawn one line per item, so a creature with ten strikes needs no change to the layout. She has no **art**, so the band for it is left out.
