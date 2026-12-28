---
title: Invite
sidebar_position: 1
app: true
icon: qr-code
description: Add people, by QR code, by email or from the Organization.
gestes: true
hide_table_of_contents: true
share_title: "Invite people"
share_description: "Bring people into an Operation by QR code, by email or from the Organization, and choose their role."
---

# Invite

## What it's for {#à-quoi-ça-sert}

[The Operation Settings: the Invite button, the To set up block and the Participants card](/img/captures/en/coordination/parametres.webp "Participants counts the people, the pending invitations and the active QR codes.")

Bring people into an Operation, with a role. The **Add people** window offers three ways:

:::cartes

- **Add** For someone already a member of your Organization. They join with no acceptance step.
- **Invite by email** For a specific person, ahead of time. They accept the invitation.
- **QR code or link** For a group, on site. Each person scans and joins in a minute, with no
  password.

:::

Bringing someone into an Operation does not bring them into your Organization, unless you ask
for it. The two roles are separate, see [Roles](/concepts/roles-visibilite).

## Turn it on {#activer}

Nothing to turn on. Inviting is reserved for the Operation's Admin and Editor. An Editor always
invites on behalf of their own Organization.

The **Add people** button (a person icon with a +) opens a window to add, invite or assign
people. It is in **Control** and at the top right of **Settings › Participants**.

In the Settings **Overview**, the **Invite** button leads to Participants, as does the **No
Participants invited** row of the **To set up** block. A read-only or closed Operation has
neither this button nor this block.

## Coordination side {#côté-coordination}

::groupe[Bring in]

### :icone[user-plus] Add people {#ajouter-des-personnes}

Members of your Organization join right away, with no email.

1. In **Control** or **Settings › Participants**, click **Add people**.
2. Leave **Name or email addresses** empty to see the members who are missing, or type a name.
3. Click **Add** on a person's row, or **Add all**.

[The Add people window: three members of the Organization to add, one pending invitation](/img/captures/en/coordination/ajouter-des-personnes.webp)

**Example.** Awa Diallo, Lucie Ferrand and Simon Roche join at once with **Add all (3)**.

:::details

In **Control**, the button is in the header, between **Filters** and **Edit**. In **Edit** mode,
**Add a user** opens the same window. It appears to the right of the panel, over the map: the
panel stays visible and updates with each addition.

In **Settings › Participants**, the window opens under the button. The table and the tab
counters update with each addition or invitation.

The **Name or email addresses** field accepts three things:

- **Nothing**: the window lists the members of your Organization who are not in the
  Operation, then the **Pending invitations**. **Add all** adds all these members at once,
  after a second confirmation click. Agents are not included.
- **A name**: the search covers your Organization, the Operation and the invitations, ignoring
  accents and capital letters.
- **One or more addresses**, separated by spaces, commas, semicolons or line breaks.
  `Name <address>` is accepted, and so is a list pasted from a spreadsheet. 50 addresses at
  most at a time.

Each person has a row, with what can be done for them:

| Situation | Button |
| --- | --- |
| Member of your Organization, not in the Operation | **Add**: they join right away, with no email |
| In the Operation, no Asset | **Assign**: choose an Asset, or **New asset in their name** |
| On an Asset | none |
| Address not in the Operation | **Invite**: an email is sent, see [By email](#par-e-mail) |
| Already invited | **Resend**, and the cross to cancel the invitation after a confirmation |
| Invitation expired | **Resend**: the link is valid for 30 more days |
| Email not sent | **Retry** |

With several addresses, a single button runs every action, for example **Add 1 person and
invite 2**. The requests go out one after the other. A failure stays on its row and does not
stop the next ones. Closing the window does not stop a request: when you open it again, you
find the rows in progress and the failures.

At the bottom of the window:

- **Role** applies to adding, inviting and the QR code. Member by default. Only an Admin can
  give the Admin role, and never by QR code.
- **Organization** appears for an Admin when several Organizations take part. It applies to
  invitations and the QR code. An Editor invites for their own.
- **Also add to the organization** appears when a person to invite is not part of it. The box
  is unchecked.
- **QR code or link** shows the QR code for the chosen role and Organization, see [By QR
  code](#par-qr-code).

Enter runs the main action, Escape closes the window. In **Assign** and **QR code or link**,
Escape goes back to the list. The role, the Organization and the box go back to their initial
value each time the window opens.

A closed Operation offers neither QR code nor **Assign**. Adding and inviting remain possible,
to give access to the Log.

:::

### :icone[qr-code] Invite by QR code {#par-qr-code}

For a group on site: each person scans the code with their phone.

1. In **Add people**, click **QR code or link**.
2. Choose the **Role** of the people who scan: Member, Actor, Observer or Editor.
3. Show the code with **Full screen**, print it with **Print**, or send it with **Copy link**.

[The QR code or link window: the code, Full screen, Print and Copy link, for the Member role](/img/captures/en/coordination/qr-code.webp)

**Example.** The Members' code is printed and put up at the entrance of the association's
premises.

:::details

A QR code never gives the Admin role. An Admin also chooses the newcomers' **Organization** when
several Organizations take part. For an Editor, it is their own. Check **Also add to the
organization** if needed: newcomers also become Members of the Organization.

An active QR code with the same choices is reused, otherwise one is created. If someone revokes
it while it is shown, the window says so and offers **Create a new QR code**.

The window shows the code, with the role and the Organization. **Copy link** copies the same
address, to send by message. In the **Invitations and QR codes** tab, **Show** opens the **QR
code ready** screen: below the code, the Field App install box has its own link and QR code,
behind **Show QR code**.

**Full screen** shows the code alone, on white, as large as the screen allows. Escape or a click
closes it. **Print** gives an A4 page with the operation name, the code, the role and the
Organization, to put up at the entrance.

Each person who scans:

- creates their account with no password, or signs in to their own;
- joins the Operation as soon as they tap **Join**;
- gets a temporary Asset in their name, unless they are already assigned to an Asset. If the
  QR code's Organization has a single Team in the Operation, the Asset goes into it.
  Otherwise it is in **No team**.

The QR code stays valid until you revoke it or the Operation is closed. It has no expiry date
and no maximum number of uses.

:::

### :icone[send] Invite by email {#par-e-mail}

For a specific person, ahead of time: they get a link valid for 30 days.

1. In **Add people**, enter the address in **Name or email addresses**.
2. Choose the **Role**. Only an Admin can invite an Admin.
3. Check **Also add to the organization** if needed.
4. Click **Invite**, on the address's row.

[An address typed in Add people, with the Invite button and the Also add to the organization box](/img/captures/en/coordination/inviter-par-e-mail.webp)

**Example.** lea.martin@example.org gets an invitation as a Member.

:::details

The link in the email opens in a browser, on the invitation page:

- without an account, the person enters their **Full name** and a **New password** of at least
  8 characters, then **Activate my account**, then **Log in**;
- they choose **Accept** or **Decline**. Nothing changes until they accept.

They must be signed in with the invited address. An email invitation does not create an
Asset: assign the person afterwards, see [Assets and teams](/equipe/moyens-et-equipes).

#### Accept an email invitation {#accepter-une-invitation-par-e-mail}

The link in the email opens in the browser, as described above. In the Field App, the
invitation also appears on the **Choose an Operation** screen, under **Pending invitations**,
with **Accept** and **Decline**. Then see [After joining](#après-avoir-rejoint).

For a trial Operation, **Accept** first shows the information described in [Before
joining](#avant-de-rejoindre), with **Report abuse**. Nothing happens before **Join**.

An account created by the invitation has no password until you activate it in the browser. In
the app, sign in with **Magic link** in the meantime.

:::

::groupe[Follow]

### :icone[list] Track invitations {#suivre-les-invitations}

Active QR codes and pending invitations, in one place.

1. Open **Settings › Participants**, **Invitations and QR codes** tab.
2. For a QR code, click **Show** or **Revoke**.
3. For an invitation, click **Resend** or **Cancel**.

[The Invitations and QR codes tab: an active QR code and a pending invitation](/img/captures/en/coordination/invitations-en-attente.webp)

**Example.** The invitation to camille.roux@example.org is still pending: **Resend** gives it
another 30 days.

:::details

The tab lists:

- **Active QR codes**, with their role, their Organization, their author and the number of
  people who joined with that code. **Show** shows it again, **Revoke** cuts it off for good. An
  Editor only sees those of their Organization.
- **Pending invitations** by email. **Resend** sends the email again and gives another
  30 days. **Cancel** stops the emailed link from working, after a confirmation.
- **Demo links**, for Exercises only, which bring nobody in: see
  [Roles](/concepts/roles-visibilite#lien-public). They show only when there are some, or for
  the Admin of an Exercise.

With no active QR code and no pending invitation, the tab shows **No active QR code**. **Create
a QR code** then opens the **Add people** window on its QR code.

A Member or an Observer sees the pending invitations, without **Resend** or **Cancel**. Active
QR codes show only for the Admin and the Editor.

:::

### :icone[building-complex] Invite into the Organization {#inviter-dans-lorganisation}

The person joins the Organization itself, not only an Operation.

1. In the Organization menu, open **People**.
2. Click **Invite**.
3. Choose the **Email address** and the **Role**: Admin, Editor or Member.

[The Organization menu, with the People entry under Operations](/img/captures/en/coordination/liste-des-operations.webp)

**Example.** Bastien Oller is invited as Editor of the Association de Prévention des Massifs du
Diois.

:::details

An Admin or an Editor can invite, but only an Admin can invite an Admin.

The **Pending invitations** tab shows the date sent and the expiry date (30 days), with
**Resend** and **Cancel invitation**.

:::

## Field side {#côté-terrain}

### :icone[qr-code] Join with a QR code {#rejoindre-avec-un-qr-code}

Scan the code with the camera, then tap **Join**.

1. Scan the QR code with the phone's camera. The Field App opens.
2. Without the app, install it from the page shown, then scan again.
3. If you are not signed in, enter your **Name** and your **Email**, then tap **Get a sign-in
   link**.
4. Open the email on the same phone and tap the link within 20 minutes.
5. Tap **Join**, then **Continue**.

[After scanning the QR code, the person agrees to join the operation and lands on the map](/videos/app-terrain/en/rejoindre-par-qr-code.mp4 "12 seconds, no sound. The video starts on the invitation: the QR code scan is not shown.")

**Example.** Gaël Morin scans the code at the entrance and lands on the map of "Veille du
massif, Glandasse".

:::details

Without the app, a page offers to install it. Install it, then open the same link again or scan
again. If you are not signed in, the screen shows what [Before joining](#avant-de-rejoindre)
describes. The next screen, after the sign-in link, shows the same information.

Nothing happens before **Join**. **Decline** leaves you out.

[The invitation to join Veille du massif, Glandasse: the position shared, the break you can take, Join and Decline](/img/captures/en/terrain/rejoindre-une-operation.webp)

#### Before joining {#avant-de-rejoindre}

Both screens the QR code opens show:

- the logo of the inviting Organization, or its initials, then **"*Organization* invites you
  to join"** and the name of the Operation. If the QR code has no Organization, it is the one
  that owns the Operation;
- **Your position is shared**: with the team of the Operation, while you are assigned to an
  Asset;
- **You can take a break**: the button is in the app, and your position is then no longer
  sent.

An Observer does not share their position: these two points are not shown to them.

On a trial Organization, the screen adds **Operation of 24 hours at most** (sharing stops when
the Operation closes) and the **Report abuse** link. It opens an email to hello@faufil.org with
the Operation's identifier and nothing else. You read it before sending.

If you already have an account, the same screen sends you a sign-in link: your name is
not changed.

#### After joining {#après-avoir-rejoint}

The **Choose an Operation** screen lists **Open Operations**, then **Preparing Operations**.
An open Operation shows the time elapsed since it started, an Operation in preparation shows
**Not started**. Closed Operations are not listed. If only one Operation is available, it
opens on its own.

With an Asset, the app then asks for **Location sharing**. Tap **I understand, continue**, then
grant location **Always**. Without an Asset, the **Me** tab offers **Choose an Asset** if the
Operation allows it, otherwise **No Asset assigned. Ask the Coordinator to assign you one.**
See [Choose your first Asset](/equipe/moyens-et-equipes#choisir-son-premier-moyen).

If you refuse location, the app stays usable. The **Location denied** banner offers **Allow**.

:::

## Without a network {#sans-réseau}

- **Without a network, I cannot join.** Joining, accepting or declining needs a network.
  Nothing is queued. The app shows **"No connection to the server right now. Retry once the
  Liaison is back."** Try again when the network returns.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **"This link is no longer valid. Ask your Coordinator for a new one."** The QR code was
  revoked, or the Operation is closed.
- **"Too many attempts. Please wait a few minutes before trying again."** A single QR code
  creates at most 20 accounts per hour.
- **"Could not join the Operation. Retry."** On a trial Organization, an Operation accepts at
  most 25 participants. Pending, unexpired email invitations count too, Observers do not.
  This message does not give the cause.
- **"Too many invitations sent. Try again tomorrow, or share the QR code."** A trial
  Organization sends at most 50 invitation emails in 24 hours, 3 to the same address, re-sends
  included. The QR code has no such limit.
- **The sign-in link has expired.** It lasts 20 minutes. Start again from the QR code.
- **Scanning a QR code changes your role.** If you are already in the Operation, you take the
  QR code's role, even if it is lower.
- **Back to sign-in during sign-up forgets the current invitation.** Scan again.
- **An Editor from a partner Organization cannot invite by email from Settings ›
  Participants.** The invitation is sent there on behalf of the owner Organization. From
  **Control**, **Add people** invites on behalf of their own.
- **An address that does not exist may be accepted by the email server.** The row then says
  **Invitation sent**: nothing shows that the email will not arrive.
