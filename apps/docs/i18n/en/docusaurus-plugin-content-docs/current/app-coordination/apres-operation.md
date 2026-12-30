---
sidebar_position: 6
title: Replay
icon: rotate-ccw-clock
description: Play back an Operation on the map.
share_title: "Replay an Operation"
share_description: "Watch an Operation's movements again on the map. The screen is hidden by default."
---

# Replay

**Replay** (formerly "Back in time") replays how the Operation unfolded on the map. It is at
the bottom of the menu, under **Analysis**, just above Settings.

[Replay at 12:40:15: the Position at banner, the Assets where they were then, the activity bar and the slider at the bottom](/img/captures/en/coordination/rejeu.webp "The trail is solid up to the chosen moment, then pale.")

:::caution Work in progress
Replay is currently **hidden by default** in the navigation: it is work in progress, not yet
offered to all Organizations. An Instance Manager always sees it. If you need it on faufil.app,
write to [hello@faufil.org](mailto:hello@faufil.org).
:::

:::reperes[Who has access]

- **Admin, Editor, Member, Actor** Open the Operation's Replay.
- **Observer** Has no access.

:::

The Journal, its export, closing and data retention are in the **After the Operation** section:
[Journal and export](/apres/journal-et-export) and
[Closing and data](/apres/cloture-et-donnees).

## Play back the Operation {#revoir-lopération}

1. **Open Replay.**\
   The Operation's history loads once. After that, the slider and playback respond right away.
2. **Drag the slider.**\
   Each Asset appears at its last recorded position at that moment, with its crew at the time.
   Its trail is solid up to that point, and the rest of its path is a pale dotted line.
3. **Or start playback.**\
   Play and Pause, at speed **×4**, **×16** or **×64**. At ×64, a 5-hour Operation replays in
   about 5 min. From live, Play rewinds to the start and replays the whole Operation.
4. **Go back to live.**\
   The banner's **Back to live** button.

:::reperes[What the screen shows]

- **The banner** At the top center of the map: **"Live"** when the map follows real time,
  **"Position at HH:MM:SS · … ago"** as soon as you go back.
- **The activity bar** Above the slider: the higher a bar, the more Assets were moving. Hover
  over it to read the time and the count.
- **The moving count** In the bottom bar, next to the time: the Assets moving at the moment
  shown.
- **With the keyboard** Slider selected, the arrows move forward or back one second, **Shift +
  arrow** one minute.

:::

## On a phone {#sur-un-téléphone}

Below 768 pixels wide, Replay opens from **More**. The map fills the screen, and the playback bar
sits above the bottom tabs.

1. **Tap or drag the slider.**\
   The chosen time shows above your finger. The slider moves one minute at a time.
2. **To reach an exact minute, raise your finger above the bar.**\
   The higher your finger, the slower the time moves, down to 16 times slower than on the bar.
3. **Tap an Asset** to read its name and its status at the chosen time. The cross closes the
   card.

The activity bar and the moving count do not show on a phone.

On a very long Operation, if the history exceeds what the server sends back at once, a message
warns that the trail may be incomplete. The start of the Operation is always kept.

:::note Limits of this first version
Replay restores the **Assets**: position, crew, trail. On the map, the **status** and its color
stay the current ones. On a phone, tapping an Asset gives its status at the chosen time. POIs,
Zones, the Journal and routes stay in their current state.
:::
