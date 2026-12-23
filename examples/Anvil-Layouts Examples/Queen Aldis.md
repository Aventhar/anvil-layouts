---
title: Aldis of Greyford
level: CREATURE 9
rarity: Unique
size: Medium
traits:
  - Human
  - Humanoid
art: Anvil-Layouts Examples/Assets/crest-aldis.svg
epithet: Queen of the Five Ports, called the Lantern Queen for the Rite she would not let die
motto: A light kept is a harbor found
perception: "+18"
languages: Common, Old Reach, Sailors' Cant
skills: Athletics +13, Deception +17, Diplomacy +21, Intimidation +17, Sailing Lore +18, Society +18
attributes.str: "+1"
attributes.dex: "+3"
attributes.con: "+1"
attributes.int: "+3"
attributes.wis: "+3"
attributes.cha: "+5"
items: +1 striking rapier, hand crossbow (10 bolts), the Rite's lantern, signet of the Five Ports
interactions:
  - "**Voice of the Harbor Hall** (aura, auditory, emotion, mental) 60 feet. Allies in the aura who can hear Aldis gain a +1 status bonus to saves against fear."
ac: "27"
saves.fort: "+15"
saves.ref: "+17"
saves.will: "+20"
saves.note: +1 status to all saves against mental effects
hp: "150"
defenses:
  - "**Lantern Bearer** ⤾ **Trigger** An ally within 15 feet fails a save against a fear effect. **Effect** Aldis raises the Rite's lantern. The ally rerolls the save and uses the better result."
speed: 25 feet
strikes:
  - "**Melee** ◆ rapier +18 (deadly d8, disarm, finesse, magical), **Damage** 2d8+7 piercing"
  - "**Ranged** ◆ hand crossbow +17 (range increment 60 feet, reload 1), **Damage** 2d6+5 piercing"
actions:
  - "**Rally the Ports** ◆◆ (auditory, concentrate, linguistic, mental) Up to three allies within 60 feet can each Step or Stride as a reaction, and gain a +1 circumstance bonus to their next attack roll before the end of their next turn. Aldis can't Rally the Ports again for 1 round."
  - "**Read the Room** ◆ (concentrate, secret) Aldis attempts a Perception check against the Deception DC of a creature she can see. On a success, she learns whether it has lied to her this round."
source: "Person: original, made for these samples, for Pathfinder Second Edition (Remaster) · Arms: drawn for these samples"
---

```anvil-layouts
layout: pf2e-statblock
blocks:
  name: # Property > title
  level: # Property > level
  rarity: # Property > rarity
  size: # Property > size
  trait: # Property > traits
  epithet: # Property > epithet
  motto: # Property > motto
  perception: # Property > perception
  languages: # Property > languages
  skills: # Property > skills
  items: # Property > items
  interaction: # Property > interactions
  ac: # Property > ac
  hp: # Property > hp
  defense: # Property > defenses
  speed: # Property > speed
  strike: # Property > strikes
  action: # Property > actions
  gm_notes: |
    She will not fight if she can talk, and she can nearly always talk. Met at the Harbor Hall, she offers the party passage up the river to Hollow Keep in exchange for word of what Vane is eating.
  source: # Property > source
```

## About this sample

The same layout as [[Ashweaver Matriarch]], **PF2e Statblock**, filled in for a person instead of a beast. The difference is in the properties:

- She has **art**, so the band with her arms, epithet and motto shows. The Matriarch has none, and the band is left out entirely.
- **Rarity** is styled by value: *Unique* is purple, *Uncommon* orange, *Rare* blue, and *Common* is hidden. Each of her **traits** is a pill of its own.
- **Attributes** and **saves** use dotted names, `attributes.cha` and `saves.will`, which stay editable in the Properties panel.
- **GM notes** is the one block typed in the note itself: point at the statblock and select **Fill in** to edit it in a form.
