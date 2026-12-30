---
title: Messages and notifications
slug: /app-terrain/notifications
sidebar_position: 1
app: true
icon: message-square
description: Write to an Asset, a Team or everyone.
share_description: "Write to the whole Operation, to a Team or to an Asset, and set up notifications."
gestes: true
hide_table_of_contents: true
---

# Messages and notifications

## What it's for {#à-quoi-ça-sert}

Each message lives in a **thread**, and the open thread is the recipient: there is no separate
recipient to pick.

:::cartes

- **Everyone** The whole Operation, coordination included.
- **An Organization** One thread per Organization, when the Operation brings together at least
  two.
- **A Team** One thread per Team.
- **An Asset** One thread per Asset, read by its crew and by coordination.

:::

A message is never edited or deleted. It can carry photos and PDFs, on both sides. Only a
message from coordination can be marked **Urgent**.

## Turn it on {#activer}

Messages have nothing to turn on, but two settings matter.

- **Can the field write?** In **Settings › Permissions**, the **Reply to messages** switch (on
  by default) lets the field write. Off, no Member or Actor can write, in any thread. Only an
  Operation Admin changes it.
- **Phone notifications.** Allow them when the app asks. Without that permission, the **More**
  tab shows it, and messages only arrive when you open the app.

## Coordination side {#côté-coordination}

::groupe[Write]

### :icone[list] Choose a thread {#les-fils}

The **Messages** tab lists the threads you can read.

1. Open the **Messages** tab.
2. Click a thread, under **Broadcast**, **Organizations**, **Teams** or **Assets**.

[The Messages tab: threads on the left, Binôme Laval's thread open in the middle, the map on the right](/img/captures/en/coordination/messages.webp)

**Example.** The **Whole Operation** thread writes to everyone, Binôme Laval's thread to its
crew only.

:::details

The **Whole Operation** thread is called "Everyone" in the field.

An Asset shows its type icon in a circle of its status color. Its thread header also shows the
photos of its crew. In the conversation, each message you receive shows its author's photo and
name, or their initials when they have no photo. Outside an Asset's own thread, the author's
Asset follows their name: "Marion Peyre · Binôme Laval · 14:46".

| Operation role | Reads | Writes |
| --- | --- | --- |
| Admin | all threads | all threads |
| Editor | Everyone, their Organization, the Teams and Assets of their Organization | their Organization, its Teams and its Assets, never Everyone |
| Observer | same as the Editor | no thread |
| Member, Actor | Everyone, their Organization, their Team, their Asset | Everyone, their Team, their Asset, if assigned to an Asset |

Without the right to write in the open thread, the field is replaced by **Read only**; hover over
it to see why. See also [Roles](/concepts/roles-visibilite).

#### Public link {#lien-public}

The public link shows messages without their authors' names. A photo or a PDF appears there as
"Image" or "Document", and cannot be opened. The **Files** tab is not there.

:::

### :icone[send] Write {#écrire}

Write in the open thread: it is the recipient.

1. Type the message in the field.
2. Tick **Urgent** if needed.
3. Press **Enter** to send. **Shift + Enter** starts a new line.

[A message is written to an Asset from Faufil Coordination](/videos/app-coordination/messages.mp4 "16 seconds, no sound.")

**Example.** "Fumée signalée au bois de Laval. Vous êtes les plus proches", marked **Urgent**, in
Binôme Laval's thread.

:::details

An **Urgent** message carries the **Urgent** badge on both sides and moves up one level in the
Journal.

[The Guet Pas de Bret thread: an ordinary message, then a message marked Urgent](/img/captures/en/coordination/message-urgent.webp)

To reply to a message you received, hover over it (or reach it with the keyboard), then click
**Reply**: the quoted message shows above the field, and **Esc** or the cross removes it. The
reply always goes to the open thread.

**Show on map** shows the place a field message was written from. The time of the position only
appears if it is more than 5 minutes away from the message ("10:23 · position at 10:09").

A send that fails shows **Not sent · Retry** under the bubble.

#### Write to several Assets {#écrire-à-plusieurs-moyens}

Select the Assets on the map or in the list, then choose **⋯ › Message each** in the selection
bar. The "Message to 3 assets" window lists the recipients; past five, **Show more** unfolds the
list. Write the text, tick **Urgent** if needed, then click **Send to 3 assets**.

The same text goes to each Asset's thread, one message per thread, with its own reads. There is
no thread shared by the chosen Assets, and no attachment.

The rights in the table of "Choose a thread" apply thread by thread: an Editor only writes to the
Assets of their Organization. The Assets whose thread you cannot write in are listed in grey and
do not count. If you can write to none of them, the entry is greyed out. A message then says how
many messages went out, and which ones were not sent, with the reason.

:::

### :icone[paperclip] Attach photos and PDFs {#joindre-des-photos-et-des-pdf}

PNG, JPEG, WebP and PDF: ten files at most, 10 MB each.

1. Click the paperclip, drag the files onto the conversation, or paste an image into the field.
2. Add a text if you like: it becomes optional.
3. Send.

[A photo attached above the field, with the text "Peux-tu repasser au-dessus de ce secteur ?"](/img/captures/en/coordination/joindre-une-photo.webp "Photo: IGN")

**Example.** A drone view, sent to Drone de veille with "Can you fly over this area again?".

:::details

A refused file gets a red line with the reason, the others stay.

While sending, the bubble shows the progress and **Cancel**, which puts the text and files back in
the field. After a dropout, **Retry** only sends the files that have not arrived yet.

During a trial, storage is limited to 50 MB. When there is no room left for a file, the message
is not sent: it comes back to the field without that file, with a red line "no room left, the
trial is capped at 50 MB". **Send** sends it without the file. A message without files always
goes. An Admin of the Organization that owns the Operation sees **See usage** under the field.

In the conversation, photos show as thumbnails (four at most, then "+2"); a PDF shows its name,
its size and a download link.

:::

### :icone[map-pin-plus] Attach a place {#joindre-un-lieu}

A message can carry a place: a point of interest, an Asset or a point on the map. The reader
clicks it to see it on the map.

1. Click the pin next to the paperclip.
2. Pick from the list, type a name or paste coordinates.
3. Add text if you like: it is optional.
4. Send.

[The "Attach a place" list above the field: the points of interest from nearest to farthest, then the greyed Assets, and Pick on the map](/img/captures/en/coordination/joindre-un-lieu.webp)

**Example.** In the Binôme Laval thread, "Citerne de Laval" with "Fill up here before you go up."

:::details

The list shows the points of interest, then the Assets. In the thread of an Asset that has a
position, it goes from nearest to farthest: a point of interest shows its distance, an Asset the time of its position. Elsewhere it is in alphabetical
order. An Asset that is paused or has no position stays greyed out, with the reason, and cannot be
attached.

Pasted coordinates are read in the six formats of **Place by coordinates**. The list shows the
point in decimal degrees, with the format it recognized.

With the keyboard, the arrows move through the list, **Enter** attaches the place and **Escape**
closes the list. The cursor then goes back to the field.

**Pick on the map** waits for a click on the map. **Cancel** or **Escape** go back to the message
without losing the text. When the map is folded, or on a phone, Control opens for the click, then
the thread comes back.

A message carries one place: picking another one replaces the first, the cross removes it. The
place stays in the draft when you switch threads, and a failed send keeps it.

The place is frozen when sent: a point of interest moved later does not change the message.
Attaching an Asset shows its position at that moment to every reader of the thread.

**Message each** carries no place.

:::

### :icone[at-sign] Mention an Asset {#mentionner-un-moyen}

Type `@` then the start of an Asset's name to name it in the text. The reader clicks the name to
see the Asset on the map, where it is now.

1. Type `@` at the start of a word.
2. Go on with the start of a word of the name: `@v` offers "Drone de veille" and "VTT de liaison".
3. Choose with the mouse, or with the arrows then **Enter**.

[After "Join @v", the list above the field: Drone de veille, Patrouille Valcroissant and VTT de liaison, each with its Team](/img/captures/en/coordination/mentionner-un-moyen.webp)

**Example.** "Join @Drone de veille at the car park" in the Binôme Laval thread.

:::details

The list shows each Asset with its Team. Accents and capitals do not count. An e-mail address does
not open the list. **Esc** closes it and leaves the text as it is.

The chosen name shows in colour in the field. Editing it turns it back into plain text;
**Backspace** right after the name removes it whole. Mentions stay in the draft when you switch
threads.

A mention does not notify the Asset and does not show it the message: only the thread's readers
see it. It holds no position, so a paused Asset can be mentioned.

:::

::groupe[Read]

### :icone[image] View a photo full size {#voir-une-photo-en-grand}

The photo opens on a dark background, with the Asset, the author, the time and the message text.

1. Click a thumbnail, or reach it with the keyboard and press **Enter**.
2. Move to the next photo of the message with the arrows.
3. Close with **Esc** or the cross.

[A drone photo full size, with Show on map, Reply, Download and Remove at the top](/img/captures/en/coordination/photo-en-grand.webp "Photo: IGN")

**Example.** "Drone de veille, Ivan Costa · 15:12 · 1 of 2", then the second view with the
arrow.

:::details

Top right: **Show on map** (if the message has a position), **Reply** (if you can write in the
thread) and **Download**. Closing takes you back to the thumbnail.

#### Remove a photo or a PDF {#retirer-une-photo-ou-un-pdf}

An Operation Admin can remove a file sent by mistake: **Remove** in a photo's view, or the trash
icon that appears when you hover over a PDF. Removal is final and applies to everyone; a
confirmation asks for it, with **Cancel** selected by default.

In place of the file, the conversation shows "Image removed" or "Document removed", on every open
workstation, without reloading the page. A photo open at the moment of removal also shows "Image
removed". The Journal records the removal, without the file name.

:::

### :icone[list-filter] Find files {#retrouver-les-fichiers}

The **Files** tab gathers the photos and PDFs of the messages you can read, day by day.

1. Open the **Files** tab, between **Messages** and **Journal**.
2. Choose **All**, **Photos** or **Documents**.
3. Filter with **All assets** and **All dates** if needed.

[The Files tab: a PDF from coordination and three photos from Drone de veille](/img/captures/en/coordination/fichiers.webp "Photo: IGN")

**Example.** "consignes.pdf", sent by coordination, and three photos from Drone de veille:
**All 4**, **Photos 3**, **Documents 1**.

:::details

Files go from most recent to oldest. The map stays visible on the right.

- **All**, **Photos** and **Documents** count the files of each. The size of the files shown
  appears next to the title.
- **All assets** and **All dates** filter by the author's asset and by day: today, yesterday or a
  day you pick. The filters stay in the page address.
- Each file shows its author's asset. A file sent from the Coordination app shows "Coordination"
  and the author's name.
- When you hover over a file, or reach it with the keyboard, **Show message** opens the thread on
  that message. **Download** saves it, and an Operation Admin can **Remove** it.
- Click a photo to view it full size.

The tab follows the thread rights (see the table in "Choose a thread"): counts and size only
include what you can read. A file sent or removed on another workstation appears or disappears
without reloading the page.

:::

### :icone[check-check] See who has read {#savoir-qui-a-lu}

Under a message from coordination in a group thread, **Read by 3 of 5** counts the reads.

1. Click **Read by…** under the message.
2. Read, Asset by Asset, **Read** or **Not read yet**.

[The Read by 7 of 10 list open under a message to the Whole Operation](/img/captures/en/coordination/lu-par.webp)

**Example.** "Read by 7 of 10": Patrouille Valcroissant, VTT de liaison and Patrouille col des
Caux have not read it yet.

:::details

In an Asset's thread, the bubble only shows **Read** or **Not read yet**. An Asset counts as
having read as soon as one person in its crew has read the message.

Only an Admin and an Editor see these reads; an Editor, only for messages written by their
Organization. The field does not see whether coordination has read it.

:::

### :icone[message-square] Read unread messages {#messages-non-lus}

A field message stays unread for you until you have displayed its thread with the window visible.

1. Look at the badge on the **Messages** tab: it counts your unread messages.
2. Click **Unread** to keep only the threads that have some.
3. Open a thread: **New messages** marks the first unread one.

[The Unread filter: Guet Justin and Binôme Laval each have one unread message](/img/captures/en/coordination/messages-non-lus.webp)

**Example.** With **Unread**, the Whole Operation (the open thread), Guet Justin and Binôme Laval
remain.

:::details

Each person in coordination has their own unread messages. The badge counts across all threads
(99+ at most), and the same number comes before the title of the browser tab. **Unread** also
keeps the open thread.

:::

### :icone[map-pin] Reply from the map {#bulle-sur-la-carte}

When the field writes, a bubble opens on the map for 10 seconds, above the Asset that wrote.

1. Hover over the bubble to pause the bar.
2. Click **Reply**, or the text to open the thread.
3. Close with the cross or **Esc**.

[Guet Pas de Bret's bubble on the map: "La fumée a disparu côté Laval."](/img/captures/en/coordination/bulle-sur-la-carte.webp)

**Example.** "La fumée a disparu côté Laval", above Guet Pas de Bret, at 15:42.

:::details

The bubble gives the Asset name, the time and two lines of the message. A bar fills for 10
seconds, then the bubble closes. It leaves no dot on the map. With the keyboard, reach the bubble
to pause the bar and show **Reply** and the cross.

- The bubble follows the Asset if it moves. If the Asset is in a group, it opens above the group.
- If the Asset is out of view, has no position on the map, or the author is on no Asset, the bubble
  opens at the bottom left of the map and says so.
- Several messages in a row: the bubble shows the latest and counts the others.
- No bubble when the thread is already open in the **Messages** tab, nor during replay.

Faufil Coordination makes no sound and shows no browser notification.

:::

### :icone[smartphone] On a phone {#sur-un-téléphone}

Below 768 pixels wide, the **Messages** tab lists the threads on the whole screen.

1. Tap a thread: the conversation opens full screen.
2. Write, then tap the arrow to send.
3. Tap the back arrow, or the browser's back button, to return to the list.

[On a phone, Binôme Laval's thread full screen, with the field at the bottom](/img/captures/en/coordination/messages-telephone.webp)

**Example.** Binôme Laval's thread, then **Map** to see where it is.

:::details

- No thread is open when you arrive: a message is only marked read once its conversation is shown.
- The magnifier right of the title opens the search and the **Unread** filter.
- **Enter** starts a new line. Only the arrow sends.
- **Map**, in the header of a Moyen's thread, opens **Control** centred on that Moyen. Back returns to
  the conversation.
- A long press on a message opens **Reply**, **Show on map** and, under a message from
  coordination, the **Read by** list.
- A photo opens full screen. Spread two fingers to zoom.
- The text you are writing and the attached files stay in the thread when you go back to the list.
- **Message**, from a Moyen's card, opens its thread. Back returns to the card.
- **Files**, in **More**, shows the photos on two columns and the filters on one line that
  scrolls. The **⋯** menu of a file offers **Download**, **Show message** and, for an Admin,
  **Remove**.

:::

## Field side {#côté-terrain}

### :icone[message-square] Choose who to write to {#choisir-à-qui-écrire}

The **Messages** tab has three tabs, and the one you open is the recipient.

1. Tap the **Messages** tab.
2. Choose **Coordinator**, **My Team** or **Everyone**.
3. Write, then tap the arrow.

[The Messages tab, on Coordinator: a photo sent, then coordination's reply](/img/captures/en/terrain/messages.webp)

**Example.** On **Coordinator**, Patrouille Valcroissant's thread: your crew and coordination read
it.

:::details

- **Coordinator**: your Asset's thread, read by your crew and by coordination.
- **My Team**: your Team's thread, read by its crews and by coordination. Missing if your Asset
  has no Team.
- **Everyone**: the whole Operation, coordination included. Messages addressed to your
  Organization also show there.

Without an Asset, only **Everyone** is offered, read only. If the Operation allows it,
**Choose an Asset** opens the list of Assets: once you have chosen one, you can write.

A message you send carries your last known position; during a Pause, it goes without a position.
From the field, a message cannot be marked urgent.

:::

### :icone[reply] Read and reply {#lecture-et-pastille}

Opening a tab records that you have read its messages, with nothing to do on your part.

1. Tap the notification, or the **Messages** tab.
2. Tap **Reply** under a message.
3. Write your reply, then send.

[A message from coordination is opened from the banner shown in the app, then answered](/videos/app-terrain/messages.mp4 "23 seconds, no sound.")

**Example.** "Bien reçu. Tu redescends par le même chemin ?", from Claire Vernet · Coordinator,
and the reply "Non, par le sud".

:::details

A badge on the **Messages** tab counts unread messages: from 1 to 9, then "9+". Each tab also
carries its own dot.

**Reply** quotes the original message to give context, but your reply always goes to the open
tab.

Each message received shows its author's photo and name, followed by their Asset
("Rose Amblard · Guet Pas de Bret") or by "Coordinator" for a message from coordination
("Claire Vernet · Coordinator"). If the phone does not know the Asset, the name shows alone.
A quote also shows its author's name.

#### Photos and PDFs received {#photos-et-pdf-reçus}

- **Photo**: tap the thumbnail to open it full screen. Spread two fingers to zoom, swipe to go to
  the next photo. The Android Back button or the cross closes the view.
- **PDF**: tap it to open it in the phone's PDF reader. With no reader installed, the app shows
  "No PDF reader on this phone".

Files kept on the phone are erased when you sign out.

:::

### :icone[paperclip] Send a photo or a PDF {#envoyer-une-photo-ou-un-pdf}

Up to 10 files per message, and the text becomes optional.

1. Tap the paperclip, to the left of the field.
2. Choose **Take a photo**, **Choose a photo** or **Choose a PDF**.
3. Add a text if you like, then send.

[A photo ready to go above the field, with the text "La fumée vue d'ici."](/img/captures/en/terrain/envoyer-une-photo.webp)

**Example.** A photo of the smoke, with "The smoke from here.", in the **Coordinator** tab.

:::details

- The chosen files show above the field. The cross removes one.
- A photo is reduced on the phone before sending. A PDF goes as is, 10 MB at most. Any other
  file type is refused, with the reason.
- Under the bubble: "Waiting to send", then the progress, then "Sent". Your other messages,
  your POIs and your status changes don't wait for the send to finish.
- **Refused**: the reason shows under the bubble, with **Retry** and **Delete**.
- **Trial full**: when the trial has no room left for a file, the text goes anyway. The
  bubble shows "Photo not sent, no room left" (or "Document not sent, no room left") and,
  below, "Sent without the photo". Files that fit go with the text. A message with no text
  where no file fits doesn't go: **Retry** once space is freed, or **Delete**. Only the author
  sees this note; the others receive a normal message.
- **Camera refused**: the app shows "Allow the camera in settings", with a button that opens
  the settings. You can still choose an existing photo.

:::

### :icone[bell-ring] Get notified {#ce-qui-fait-sonner-le-téléphone}

The phone shows a notification for a message from coordination, an Alert and arrival.

1. Allow notifications when the app asks.
2. On Android, grant "Do Not Disturb" access in **More › Urgent notifications**, so an SOS and
   an **Urgent** message also ring in "Do Not Disturb".
3. Tap a notification to open the tab it leads to.

[The "Urgent: Claire Vernet" notification on the home screen: "Le feu passe la crête côté sud."](/img/captures/en/terrain/notification-urgente.webp "On iPhone, an urgent message gets through Focus, but stays silent in silent mode.")

**Example.** "The fire is crossing the ridge on the south side. Head down to the hut now.", from
Claire Vernet, phone locked.

:::details

Today, the phone shows a notification for three events:

- A **message from coordination**. The app checks for new messages every 15 seconds, including in
  the background. The notification shows the author's name and the start of the message. It does
  not show when the **Messages** tab is open, nor for a message written from the field.
- An **Alert**, on the phone of an Alert Responder, an Admin or an Editor. The app checks for
  Alerts every 15 seconds, including in the background. The notification gives the cause and the
  person, and for an SOS how far it is from you. It never gives coordinates. It shows when the Alert opens, then a second time if no one has
  taken charge after 10 minutes. An Alert already open when the app starts also shows, if no one
  has taken charge. Nothing shows for the Alert you raised yourself, nor when the **Alerts** tab
  is open. Tapping the notification opens the **Alerts** tab.
- **Arrival**: your Asset is less than 50 m from its destination. The whole crew is notified,
  you included, even if you are alone on the Asset. If you press **I've arrived**, only the other
  crew members are notified. The phone detects the arrival itself: the notification shows right
  away, network or not, and only once, even when the server confirms it afterwards. With the app
  open, it does not show if you are already looking at the tab it leads to. Phone in your pocket
  or screen off, it always shows. It says "Arrived:" followed by the point's name. On a tour, it
  gives the next point and its distance, or "Tour complete".

#### Notifications sent by the server {#notifications-envoyées-par-le-serveur}

Except on a self-hosted instance, the server also sends a notification: on Android through
Firebase Cloud Messaging, Google's service, and on iPhone through Apple's. It arrives even when
the app is closed, for these three events and for the others: new destination, assignment, status
changed by coordination, Team change, tour updated. An event that arrives through the app and
through the server shows only once. On Android, the phone needs Google services.

What goes through Google or Apple only says the type of event, never a name, a text or a position.
On receipt, the phone asks the Faufil server for the rest, with your session: the person, the text
of the message, the destination's name and distance, the new status. The server only answers the
recipients of the event who are still members of the Operation.

- **No answer within 3 seconds** (slow server, no network): the notification rings with the
  general text, for example "You received a message.". If the answer arrives later, the text is
  completed without ringing a second time.
- **The distance** is measured as the crow flies from your last position, if it is less than 30
  minutes old. The notification never gives coordinates.
- **Locked screen**: if you set Android to hide notification content, only the app's name shows.
- **On iPhone, when the app is closed**, the notification keeps the general text, written in the
  iPhone's language.

**Opening of the Operation.** When the Operation becomes "Open", each person assigned to an Asset
receives "Operation open": "Open Faufil to send your position.". The person who opened it receives
it too, if they are assigned to an Asset. The notification rings like a new destination.

- Tap the notification, or **Open**, to open the app on this Operation, even if another one is
  on screen.
- The notification goes away when you open the Operation.
- Nothing shows if the app already shows this Operation, or if the Operation is no longer open
  when the notification arrives. On iPhone, with the app closed, this last case is not checked.
- An Observer and a person without an Asset receive nothing. Closing the Operation or moving it
  back to preparation sends no notification.

:pastille[Auto-hébergement] The other events do not make the phone ring yet.

The permanent, silent tracking notification shows your Asset's status and the time of the last
position. On Android, a second notification is added on the way, without network or during a
solo outing ([The tracking notification](/app-terrain/suivi-position#la-notification-de-suivi-android)).
They update in the background, without ringing. Everything else appears when you open the app.

#### Notification buttons {#boutons-des-notifications}

Some notifications have buttons:

- SOS, Missed check-in, Signal lost, no movement: **Take charge** and **Map**.
- Message from coordination: **Reply**.
- New destination: **Accept** and **Route**.
- Tracking, on the way: **I've arrived** and **Route**.
- Operation open: **Open**.
- Solo outing: **All good**.

What the buttons do:

- **Take charge** and **I've arrived** open the app, which asks you to unlock the phone: a press
  in a pocket does nothing. The app makes the gesture and shows the result.
- **Map** and **Route** open the **Map**, on the Alert or on the route.
- **Reply** and **Accept** do not open the app. The reply quotes the message and goes into the
  same thread. The notification then says "Reply sent", or "Will be sent when the network is
  back" until the server has received it.
- In a thread you cannot write in, the notification has no **Reply** button.
- An Information, a low battery and an Alert already taken in charge have no button.
- For an Operation other than the one open, the app offers to open it. The gesture never goes
  into another Operation.
- Session expired: the notification says "Not sent. Open Faufil to sign in again.".

Limits:

- **On iPhone, with the app closed**, **Reply** also shows in a thread you cannot write in.
  Nothing is sent, and the notification says "You cannot reply in this thread.".
- **A message the app saw before the server** (the check every 15 seconds) has no **Reply**
  button. Tap the notification to reply in the **Messages** tab.
- :pastille[Auto-hébergement] **Reply** and **Accept** only exist on notifications sent by the
  server. Alert notifications have their buttons.

#### Urgent notifications {#notifications-urgentes}

On Android, each type of notification has its own channel, with its own sound and a colored badge
on the right. You can turn a channel off in the app's Android settings without turning off the
others.

- **SOS**: an SOS, an SOS nobody handled. A 30-second alarm and a long vibration. Rings in silent
  mode, and in "Do Not Disturb" if access is granted.
- **Urgent**: an **Urgent** message, a Missed check-in, a Signal lost. Three strokes and three
  vibrations. Rings in silent mode, and in "Do Not Disturb" if access is granted.
- **Messages**: a message from coordination. One short sound and one vibration. In silent mode,
  vibrates or stays silent. Silent in "Do Not Disturb".
- **Destinations**: a destination received or removed, the arrival. Two notes and two
  vibrations. In silent mode, vibrates or stays silent. Silent in "Do Not Disturb".
- **Next point**: the automatic move to the next point of a tour. One short low note, one brief
  vibration. The notification says "On the way". You can turn this channel off on its own.
- **Information**: assignment, status, Team, tour, Low battery, Alert handled or closed. No
  sound.

SOS and Urgent ring on the alarm volume. An SOS alarm stops after 30 seconds, or when you dismiss
the notification. For them to ring in "Do Not Disturb", grant access in the **Urgent
notifications** setting of the **More** tab.

A destination received, its withdrawal and your Asset's arrival share one notification: the
latest replaces the one before. An arrival that comes in late does not replace a newer
destination.

A channel turned off before the update stays off. If you had turned off "Alerts and urgent
messages", SOS and Urgent stay off.

On iPhone, each type has the same sound as on Android and its badge on the right, except Messages.
SOS and Urgent get through Focus, but stay silent in silent mode. Messages and Destinations are
silent in silent mode and in Focus. Information shows without a sound. The move to the next point
plays its short note, without a vibration of its own: the iPhone does not let the app choose the
vibration.

#### What goes away on its own {#ce-qui-disparait-seul}

- **Message**: when you read it in the app.
- **Destination received**: replaced by the arrival or the withdrawal.
- **Arrival, destination withdrawn**: at the next destination, otherwise after 12 hours.
- **Information**: after 12 hours on Android. On iPhone, when you open the app.
- **Signing out**: every notification of the session.

SOS and Urgent stay until someone takes charge, see
[Alert notifications](/securite/alertes#notifications).

:::

## Without a network {#sans-réseau}

- **A message written without a network goes when the network comes back.** It waits with
  **Waiting to send**. The queue holds 200 sends at most.
- **The server refuses a waiting message.** Its text returns to the field, and **Dismiss this
  refused message** removes it.
- **A message with photos or PDFs waits with its files.** Even with the app closed, it goes
  when the network is back. If you sign out, it counts as waiting, then is erased from the
  phone.
- **A photo or a PDF already opened reopens without a network.** Otherwise, the app shows "No
  network" with **Retry**.
- **On the coordination side, there is no queue.** An unsent message is lost if you reload the
  page.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **Nothing rings when the app is closed.**
  :pastille[Auto-hébergement]{#on-a-self-hosted-instance-nothing-rings-when-the-app-is-closed}
  If the system stops the app, messages and Alerts only show when it reopens. For an Alert, e-mail is the fallback. The
  Journal and Faufil Coordination stay the reference.
- **On an Android phone without Google services, nothing rings either when the app is closed.**
  As on a self-hosted instance, messages and Alerts only appear when the app reopens.
- **An Editor cannot write in "Everyone".** Only an Admin can.
- **A HEIC photo is refused.** Convert it to JPEG.
- **A message counts as read as soon as its tab shows on the phone.** Even if nobody has looked
  at it closely.
