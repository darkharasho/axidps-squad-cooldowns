# Squad Cooldowns

An [axidps](https://github.com/darkharasho/axidps) plugin for commanders. It shows which of your
squad's big cooldowns (veil, portal, bubble, wells, pulls, breach) are ready, from the skills your
squad mates are seen casting. Squad mates don't need axidps.

## What it does

- **Squad Cooldowns** (the board) has one line per kind of skill:
  - a dot per squad mate seen using it, filled when it should be ready;
  - how many are ready, and when the next one comes back.

  Click a line to list who has it: their spec, name and "ready", a countdown, "away" or "down".
  Click it again to fold it. Squad mates who aren't near you, or are downed or dead, show a grey
  dot and aren't counted. A line where everyone is ready is bright; one where nobody is, dimmed.
- **Squad Cooldowns — Rows** is a page in the hub's Options (under Plugins), with **Pop out** so
  you can edit while you watch the board. Add, remove, reorder and hide lines, and add skills
  with **+ Add skill**, each with its icon. Click a line's name to rename it: type any name (up
  to 24 characters) and press Enter, or pick a suggested one. Typing needs the page in the hub.
  - **Search** every profession skill worth tracking (about 950: heals, utilities, elites, and
    weapon and profession skills with a 15 s recharge or more) by name, elite spec or profession,
    or by skill id. Enter adds the first match. Typing needs axidps 1.0.30 or later, with the page
    in the hub (a popped-out page can't type); the lists below work anywhere.
  - **Seen in squad:** skills your squad mates have cast this session, most used first.
  - **Common:** the big WvW cooldowns for each profession.
  - **All skills:** everything the search covers, by profession.

  Change a skill's recharge with − and + (traits, or a wrong value). **Reset to defaults** puts
  back the shipped lines after a second click.

### The times are estimates

Every time on the board has a `~`. The plugin sees when someone *starts* casting a skill near you
and adds the skill's recharge, adjusted for what it can see:
- **Alacrity** on that squad mate speeds their timers up while it lasts.
- **Mimic:** a mesmer's next utility skill after Mimic counts as 1 s.
- **Traits** and other recharge cuts it can't see directly: when someone uses a skill sooner than
  the board expected, it takes that as their recharge for that skill from then on.

Something it never saw (alacrity while they were away from you, a reset from another skill) can
still put a skill ready before the board says. A cancelled cast still counts as used. A
squad mate is only listed once you've seen them use the skill, and drops off after 10 minutes
without using it. The default recharge times are the WvW ones.

### Settings

In the plugin's cog in the hub:
- **WvW only:** on by default. Outside WvW the board says so; it keeps tracking.
- **Show:** the whole squad, or my group.

It only displays: it never presses anything or acts for you, and it covers only your own squad.

## Why it needs `combat`, `api.guildwars2.com` and `render.guildwars2.com`

The board reads when your squad mates cast skills. axidps only sends those to plugins that ask for
`combat`, shown to you as "Reads combat events involving your squad (hits, heals, boons, casts)".
It never includes positions.

The Rows page looks up a skill on `api.guildwars2.com` when you add one from "Seen in squad", to
get its name and recharge, and loads skill icons from `render.guildwars2.com`, ArenaNet's image
server. Nothing else goes over the network, and nothing about you or your squad is sent: only the
skill id.

`squad` (basic) gives the plugin your squad, its subgroups and who is near you. `game` (basic)
tells it whether you're in WvW. The two windows share your lines on the
`darkharasho.squad-cooldowns.rows` channel: only the line definitions travel, never combat data.
The plugin stores nothing but its settings.

## License

MIT
