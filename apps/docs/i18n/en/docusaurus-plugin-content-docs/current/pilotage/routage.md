---
title: Routing and tours
sidebar_position: 3
app: true
icon: route
description: Share points out between Assets.
share_description: "Give an Asset an ordered list of points to visit, and split the points between several Assets."
gestes: true
hide_table_of_contents: true
---

# Routing and tours

## What it's for {#à-quoi-ça-sert}

:::cartes

- **A Tour** The ordered list of POIs an Asset has to visit. Its current Dispatch, if it has one,
  comes first, see [Send an Asset](/pilotage/envoyer-un-moyen).
- **A planned POI** A POI in the Tour with no active route as long as the Asset is not heading
  there. A POI is in only one Tour at a time.
- **New routing** Spreads POIs across several Assets and suggests a visiting order for each.
  Nothing goes out to the crews before **Apply**.

:::

Applying a Tour does not create a Dispatch. An Asset with no Dispatch leaves for its first POI
when someone taps **Navigate to the next point**, or when it leaves the POI it reached if the
Operation allows it.

## Turn it on {#activer}

Routing has nothing to turn on. In **Settings › Permissions**, three switches set how the Tour
works in the field:

- **Pick their own POI** (on by default): a Member can add a POI to their Tour.
- **Reorder their tour** (off by default): the crew changes the order of their Asset's planned
  POIs. The current Dispatch does not move.
- **Move on to the next POI automatically** (on by default): when the Asset leaves the POI it
  reached, it heads to its first planned POI without anyone tapping **Navigate**. An existing
  Operation keeps its setting.

[Settings › Permissions: Pick their own POI, Reorder their tour and Move on to the next POI automatically, with their effect in the Field App](/img/captures/en/coordination/poi-suivant-automatique.webp)

### Move on to the next POI automatically {#passer-seul-au-poi-suivant}

With this setting, the Asset stays Active while it is on site.

It counts as gone once someone in the crew has come within 50 m of the POI and then each person
has sent two positions in a row more than 75 m away.

The server then makes its first planned POI its new Dispatch: the Asset goes En route, the whole
crew is told of the new destination, and the Journal records an automatic move.

- **Navigate to the next point** stays available on site, to leave earlier.
- Nothing starts while the Asset is paused or Out of service, after the Dispatch is cancelled, or
  in a closed Operation.
- After **I've arrived** tapped from afar, without coming within 50 m, nothing starts on its own.
- With no planned POI at the moment of leaving, nothing starts. A POI added later waits for
  **Navigate**.
- Without a network, the phone keeps the old destination. The server makes the move when the
  positions arrive, in the order they were taken.

## Coordination side {#côté-coordination}

The **Routing** tab shows the current Tours. Preparing, editing and deleting a Tour is reserved
for an Admin or an Editor, while the Operation is open. Other roles view the Tours and center the
map.

::groupe[Prepare]

### :icone[route] Choose Assets and POIs {#nouveau-routage}

**New routing** opens a window in two steps. The first one picks who goes and where.

1. In the **Routing** tab, click **New routing**.
2. Tick the Assets on the left. Filter by **Profile**, **Team** and **Status** if needed.
3. Tick the POIs on the right. The **State** filter shows **Free only** by default.
4. Click **Suggest a distribution**.

[New routing, step 1: ten Assets ticked on the left, eight free POIs ticked on the right](/img/captures/en/coordination/nouveau-routage.webp)

**Example.** The ten available Assets and the eight free POIs, including Abri de Valcroissant and
Col des Caux.

:::details

The **Current Tour** column shows what each Asset already has to do. An Asset cannot be ticked,
and appears greyed out, when it is in Pause, Out of service, or when its position is not known
(**Position unknown**). It becomes tickable as soon as its position arrives, without closing the
window. To make it send its position, turn on location sharing in its crew's Field App.

POIs have a search by name or address, a **State** filter (**Free only**, **Free and planned**,
**All**), a filter by Type and **Dangerous**. A POI an Asset is heading to cannot be ticked.

When the window opens, available Assets and free POIs are ticked. The box at the top of the column
ticks the rows shown; **All available**, **All** and **None** act on the whole list. Only rows
that are ticked and shown go into the calculation.

You need at least one Asset. With no POI ticked, Faufil reorders the POIs the ticked Assets
already have.

:::

### :icone[circle-check] Check and apply {#vérifier-et-appliquer}

The proposal gives, for each Asset, the visiting order and the estimated times.

1. Read the Tours through. **Added** and **Moved** flag what changes.
2. To change the order, drag a POI by its handle.
3. Click **Apply**. The crews see their Tour in their app.

[The points are shared out between the available Assets, then the proposal is applied](/videos/app-coordination/routage.mp4 "18 seconds, no sound.")

**Example.** 4x4 Die gets six POIs. Local de l'association and Citerne de Laval are **Moved**.

:::details

[New routing, step 2: the proposal per Asset on the left, the preview of the Tours on the map on the right](/img/captures/en/coordination/repartition.webp)

Below the Tours come the excluded Assets, then the unassigned POIs, each with its reason
("paused", "unknown position", "profile without routing", "no route found", "already
dispatched"…). The preview map links the points in the proposed order: these lines do not follow
the roads.

With the keyboard, Space or Enter picks a POI up, the arrows move it, Space or Enter drops it, Esc
cancels. A POI does not change Asset, and the current Dispatch stays first. Times are recalculated
for this order, without optimizing it again. **Restore the proposed order** undoes your changes on
that Asset.

**Back to selection** keeps your choices, but not the order you changed by hand. **Apply** stays
greyed out if nothing changes. If a Dispatch or a Tour has changed in the meantime, nothing is
written: **Compute again** redoes the proposal.

Current Dispatches are never taken away, and a pinned POI stays with its Asset. The unpinned
planned POIs of a ticked Asset can move to another one.

The server does the calculation, on road travel times, avoiding Restricted Zones and dangerous
POIs. It balances the load between Assets. Times do not include time spent on site. They are
counted on flat ground, even on foot.

:::

::groupe[Follow]

### :icone[list] Follow the Tours {#la-liste}

Each Asset has its card in the list, and its Tour drawn on the map.

1. Open the **Routing** tab.
2. Read each Asset's POIs, numbered in visiting order.
3. Click **Show the N free POIs** to open the **Points of interest** tab.

[The Routing tab: the Tours of 4x4 Die, 4x4 Laval and Binôme Laval, in the list and on the map](/img/captures/en/coordination/routage.webp "Routes are a suggestion.")

**Example.** 4x4 Die is **En route** to Citerne de Sallières, then has three pinned POIs.

:::details

- **En route** marks the POI the Asset is heading to.
- The pin marks a **pinned** POI: added from the Field App, or a Dispatch put back at the top of
  the list by a direct send to another POI. A new routing does not give it to another Asset.
- The time is an estimate. A dash means the route is not known.
- On foot, the time of a trip includes the climb and the descent. If the server does not know the
  terrain, it is counted on flat ground.

The summary at the top of the list gives the number of Tours, the number of POIs and the estimated
end time.

#### The map {#la-carte}

In this tab, each Tour is drawn in full, with one color per Asset: a solid line for the current
leg, dashes and direction arrows for the rest. These lines follow the roads. Each POI in a Tour is
a circle in the Asset's color, carrying its visiting number; other POIs are faded. Routes are a
suggestion.

:::

### :icone[pencil] Act on a Tour {#agir-sur-une-tournée}

A Tour's **⋯** menu extends it, reorders it, centers it or deletes it.

1. Open the Tour's **⋯** menu.
2. Choose **Add POIs to this Tour**, **Reorder**, **Center on the map** or **Delete Tour**.

[The ⋯ menu of 4x4 Die's Tour, with Delete Tour in red](/img/captures/en/coordination/tournee-menu.webp)

**Example.** **Delete Tour** on 4x4 Die frees its 3 planned POIs. Its current Dispatch carries on.

:::details

- **Add POIs to this Tour** opens New routing with only this Asset ticked and no POI.
- **Reorder** moves the planned POIs with arrows, then **Save order**. The current Dispatch stays
  first.
- **Delete Tour** works without confirmation: its planned POIs become free again, the current
  Dispatch carries on.

As soon as the Asset has no Dispatch left (right after **Apply**, on arrival, or after a recall),
the **Navigate to the next point** button appears on its card: it makes the first planned POI its
new Dispatch.

During a Pause, **Navigate to the next point** is greyed out, with "Asset paused: nothing starts
until it resumes.", and so is **Add POIs to this Tour**.

**Delete all Tours** frees all the Operation's planned POIs, after confirmation.

#### Automatic changes {#changements-automatiques}

A Tour also changes without any action from coordination:

- an Asset set to Out of service or removed from the Operation loses its planned POIs;
- a deleted or archived POI leaves the Tour;
- a POI that is moved or becomes dangerous makes the order recalculate;
- closing the Operation closes all Tours.

A Pause keeps the Tour. Each Tour change is written to the Journal ("Tournée de VL 1 : …").

:::

### :icone[smartphone] On a phone {#sur-un-téléphone}

Below 768 pixels wide, **Routing** is under **More**. The panel lists the Tours under the map.

1. Tap **New routing**: the window fills the screen.
2. Tick the Assets, tap **Next**, then tick the POIs and tap **Propose**.
3. Read the proposal, then tap **Apply**.

[On a phone, New routing at step 3: the proposal for 4x4 Die and 4x4 Laval, with Apply at the bottom](/img/captures/en/coordination/routage-telephone.webp)

**Example.** 4x4 Die and 4x4 Laval, four free POIs, then **Apply**.

:::details

- At the bottom of the screen, **Back** returns to the previous step and keeps your choices. The
  number of Assets or POIs ticked stays visible.
- **Show on map** opens a preview of the proposal. The cross brings you back to the review.
- To change the order of a proposal, tap **Reorder**, the arrows to the right of the Asset's name,
  then move a POI up or down.
- Closing the window after changing a choice asks for confirmation: **Discard** loses the
  choices, **Keep going** goes back to them.
- In the panel, **Reorder** shows a button to move each planned POI up or down.
- The button at the bottom left of the map shows the legend of the routes.

:::

## Field side {#côté-terrain}

### :icone[route] Follow your tour {#suivre-sa-tournée}

When your Asset has planned POIs, the map draws your tour in blue and the **Tour** strip appears
above the tabs. Each POI shows its number, filled for the one you are driving to.

1. Tap the **Tour** strip to see the current POI and the next ones, with the distance, duration and
   climb of each step. The map shows the tour above the list, then goes back to where it was.
2. On arrival, the next POI shows at the top of the map with its number: "Next", its distance, its
   duration and its name.
3. Tap **Navigate** to make it your destination.

[The tour drawn on the map, the Tour strip "7 points · 34.1 km · 23 h 31", and Abri de Valcroissant as Next, with Navigate](/img/captures/en/terrain/tournee.webp "© IGN")

**Example.** At the first POI, the phone offers "Next · 860 m · 14 min, Abri de Valcroissant".

:::details

The strip gives what is left to do, the current trip included: "8 points · 12.1 km · 6 h 45". It is
hidden while navigating, and the map then keeps only the current trip and the next step.

Distances and durations follow the paths, and the walking time takes the slope into account. The
climb of a step shows from 20 m. On the way, the total climb is not shown: the climb of the current
trip is not known. A step without a path is drawn as a straight dotted grey line ("No path · 550 m
in a straight line"), and the total starts with "At least". A step not computed yet is not drawn,
its distance is straight-line and the strip has no total. For a boat or an aircraft, nothing is
drawn and distances are straight-line.

**Added** marks a POI someone else put in your tour, **Pinned** a POI that stays in yours.

On arrival, the message "Arrived at …" shows once, whether the arrival comes from the phone, the
server or **I've arrived**.

**Navigate** makes the next POI your new destination and starts navigation. Without this gesture,
nothing starts, unless the Operation has **Move on to the next POI automatically**: the next POI
becomes your destination when you leave the POI you reached, and navigation resumes if it was on
at the arrival. There is no button to skip a POI: remove it from your tour.

#### Create your tour {#créer-sa-tournée}

When your Asset has no tour, you can build one on the map, with the same rights as **Go there**:
an Asset, a role other than Observer, and **Pick their own POI** on.

1. Tap **Add a POI**, then **Create a tour** at the bottom of the sheet. From a POI's card, **Start
   a tour** does the same, starting with that POI.
2. Tap the POIs in the order you will visit them. Each one gets its number, and the line and the
   total follow.
3. Tap **Finish**. The points are already saved: the cross also closes the sheet.

- **Remove the last one** removes the last point added from this sheet. A point added before, or by
  coordination, stays.
- **Place a new point** opens the target and the choice of type. The new POI goes next. This
  button only shows if the Operation lets you create POIs.
- A POI already in another Asset's tour shows "Already in another tour" and nothing changes.
- If you are on your way to a POI, it stays first and the points go after it.
- The points are sent one after the other, in the order you tap them. A POI that coordination adds
  meanwhile shows at its own place.
- With a screen reader, find the POI with the map search, then tap **Add to the tour** on its card.

#### Change your tour {#changer-sa-tournée}

- **Remove from my tour**: the **⋯** menu of a POI removes it, without confirmation. On the POI
  in progress, it ends the Dispatch: the next POI waits for **Navigate**. A reached POI has no
  menu. Coordination sees it in the Journal.
- **Add to the tour**: from a POI's card, when the Operation allows **Pick their own POI**, puts
  this POI last in your tour, pinned. A POI already in a tour cannot be added.
- **Reorder**: offered only if the Operation allows it, from two planned POIs upward. Move the
  POIs up or down, then tap **Done**.
- **During a Pause**, **Navigate** to the next POI is unavailable. Removing and reordering are
  still possible.

At the end of the tour, the strip and the destination card disappear.

#### When coordination changes your tour {#quand-la-coordination-change-la-tournée}

A **Tour updated** message says what changed (POIs added, removed, order changed), and the next
POI shown follows. The server also sends a notification, except on a self-hosted instance, see
[Messages and notifications](/app-terrain/notifications#notifications-envoyées-par-le-serveur).

An Observer sees the tour without any button.

:::

## Without a network {#sans-réseau}

- **Create a tour** is greyed out, with "No network".
- **Changing the tour is refused.** Adding, removing, reordering and moving to the next POI show
  "No link: the tour did not change". Nothing is queued and nothing changes on screen: try again
  when the link comes back.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **Arrival does not move on to the next POI.** Tap **Navigate** in the Field App, or **Navigate
  to the next point** at coordination. With **Move on to the next POI automatically**, it moves
  when the Asset leaves the POI.
- **A nautical or aerial Asset is excluded from routing.** It shows with "profile without
  routing".
- **At most 100 Assets and 1,000 POIs per calculation.** Beyond that, the calculation fails with a
  generic message.
- **The number of POIs in the summary also counts current Dispatches.**
- **Distances in the tour are straight-line.** Not by road.
- **The strip counts the POIs left.** Not those already visited: a reached POI leaves it as soon
  as you set off for the next one.
