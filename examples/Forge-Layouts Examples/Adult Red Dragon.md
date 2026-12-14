---
name: Adult Red Dragon
level: CREATURE 14
rarity: Common
alignment: CE
size: Huge
traits:
  - Dragon
  - Fire
sigil: Forge-Layouts Examples/Attachments/icons/icon-flame.svg
perception: "+26; darkvision, scent (imprecise) 60 feet, smoke vision"
languages: Common, Draconic, Dwarven, Orcish
skills: Acrobatics +23, Arcana +25, Athletics +29, Deception +25, Diplomacy +25, Intimidation +27, Stealth +23
abilities.str: "+7"
abilities.dex: "+3"
abilities.con: "+6"
abilities.int: "+3"
abilities.wis: "+4"
abilities.cha: "+5"
interactions:
  - "**Smoke Vision** Smoke doesn't impair a red dragon's vision; it ignores the concealed condition from smoke."
ac: "37"
saves.fort: "+28"
saves.ref: "+25"
saves.will: "+26"
saves.note: +1 status to all saves vs. magic
hp: "305"
immunities: fire, paralyzed, sleep
weaknesses: cold 15
defenses:
  - "**Dragon Heat** (arcane, aura, evocation, fire) 5 feet, 3d6 fire damage (DC 30 basic Reflex)"
  - "**Frightful Presence** (aura, emotion, fear, mental) 90 feet, DC 33"
  - "**Attack of Opportunity** ⤾ Jaws only."
speed: 50 feet, fly 150 feet
strikes:
  - "**Melee** ⬥ **jaws** +29 (fire, magical, reach 15 feet), **Damage** 3d12+15 piercing plus 2d6 fire"
  - "**Melee** ⬥ **claw** +29 (agile, magical, reach 10 feet), **Damage** 3d10+15 slashing"
  - "**Melee** ⬥ **tail** +27 (magical, reach 20 feet), **Damage** 3d12+13 slashing"
  - "**Melee** ⬥ **wing** +27 (agile, magical, reach 15 feet), **Damage** 2d10+13 slashing"
spells:
  - "**Arcane Innate Spells** DC 35; **4th** suggestion; **Cantrips (6th)** detect magic, read aura"
actions:
  - "**Breath Weapon** ⬥⬥ (arcane, evocation, fire) The dragon breathes flames that deal 15d6 fire damage in a 50-foot cone (DC 36 basic Reflex). It can't use Breath Weapon again for 1d4 rounds."
  - "**Draconic Frenzy** ⬥⬥ The dragon makes two claw Strikes and one wing Strike in any order."
  - "**Draconic Momentum** When the dragon scores a critical hit with a Strike, its Breath Weapon recharges."
source: "Stats: Pathfinder Bestiary pg. 112 (legacy content) · Sigil: drawn for these examples"
---

```forge-layouts
layout: pf2e-statblock
blocks:
  gm_notes: |
    Opens with Breath Weapon from the air, then lands to use Draconic Frenzy on whoever is closest. Every critical hit recharges the breath, so keep the party spread out.
```

## About this example

Everything in the statblock comes from this note's properties, read by one layout:

- **Traits** are a list. The layout draws one pill per item, so a creature with
  one trait or ten needs no change to the layout. Rarity is styled by value:
  *Common* is hidden, and Uncommon, Rare and Unique each get their own colour.
- **Ability modifiers and saves** use dotted names, `abilities.str` and
  `saves.fort`, which stay editable in the Properties panel. The layout would read
  the same names from a group (`saves:` with `fort:` under it) just as well.
- **Strikes, defenses and actions** are lists too, one line each. A creature with
  ten strikes needs no changes to the layout.
- **GM notes** is the one block typed in the note itself: point at the statblock
  and press **Fill in** to edit it in a form.
- There is no `art` property, so the portrait is left out entirely.
