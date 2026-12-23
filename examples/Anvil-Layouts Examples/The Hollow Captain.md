---
title: The Hollow Captain
type: Medium Undead, Neutral Evil
cr: 5 (XP 1,800; PB +3)
sigil: Anvil-Layouts Examples/Assets/icons/icon-broken-crown.svg
ac: "17"
initiative: +3 (13)
hp: 97 (13d8 + 39)
speed: 30 ft.
skills: Athletics +6, Intimidation +5, Perception +4
vulnerabilities: Fire
resistances: Necrotic
immunities: Poison; Exhaustion, Frightened, Poisoned
senses: Darkvision 60 ft.; Passive Perception 14
languages: Common, Old Reach
source: "Creature: original, made for these samples, for fifth edition (2024) rules · Banner: drawn for these samples"
---

```anvil-layouts
layout: statblock-5e
blocks:
  name: # Property > title
  type: # Property > type
  cr: # Property > cr
  ac: # Property > ac
  initiative: # Property > initiative
  hp: # Property > hp
  speed: # Property > speed
  abilities: # Section > Abilities
  skills: # Property > skills
  vulnerabilities: # Property > vulnerabilities
  resistances: # Property > resistances
  immunities: # Property > immunities
  senses: # Property > senses
  languages: # Property > languages
  traits: # Section > Traits
  actions: # Section > Actions
  bonus_actions: # Section > Bonus actions
  reactions: # Section > Reactions
  gm: |
    The last captain of Aldric Vane's guard, who gave his ration to the gate watch and starved on the walls of Hollow Keep in 1041 AF. He fights on the walls, never in the yard. Players who say Vane's name get one question answered, truthfully, and then he attacks.
  source: # Property > source
```

## Abilities

|      | STR | DEX | CON | INT | WIS | CHA |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: |
| Score | 16 | 14 | 16 | 10 | 13 | 15 |
| Mod | +3 | +2 | +3 | +0 | +1 | +2 |
| Save | +3 | +5 | +6 | +0 | +4 | +2 |

## Traits

***Sunlight Sensitivity.*** While in sunlight, the captain has Disadvantage on ability checks and attack rolls.

***Bound to the Keep.*** If the captain is destroyed inside Hollow Keep, it re-forms in the granary at the next nightfall, unless the granary has been burned.

## Actions

***Multiattack.*** The captain makes two Starving Blade attacks.

***Starving Blade.*** *Melee Attack Roll:* +6, reach 5 ft. *Hit:* 8 (1d10 + 3) Slashing damage plus 7 (2d6) Necrotic damage. A creature hit by both attacks in one turn can't regain Hit Points until the end of its next turn.

***The Last Ration (1/Day).*** The captain eats the last of the keep's grain and regains 30 Hit Points.

## Reactions

***Hold the Wall.*** *Trigger:* A creature the captain can see moves within 5 feet of it on a wall or rampart. *Response:* The captain makes one Starving Blade attack against it. On a hit, the creature's Speed becomes 0 until the end of the turn.

## About this sample

**5e Statblock** draws a banner from the creature's haunt, with its name, type and challenge rating over it. The vitals and the lines under the ability table are properties; the **ability table**, **traits**, **actions** and **reactions** are the sections above, pulled in by their headings and styled by the layout. A creature with no bonus actions, like this one, simply has no section for them, and the layout leaves the part out.
