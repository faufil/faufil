---
sidebar_position: 2
title: Sign in
icon: log-in
description: Create an account and sign in.
share_title: "Sign in to Faufil Coordination"
share_description: "Sign in with a link sent by email or with a password, and turn on two-factor authentication."
---

# Sign in to Faufil Coordination

You sign in with a **magic link** sent by e-mail, or with **e-mail and password**.

1. **Open Faufil Coordination in the browser.**
2. **Enter your e-mail.**\
   Then open the magic link you received, or enter your password.
3. **Enter the two-factor code, if asked.**

[The Faufil Coordination sign-in screen: the Password and Magic link tabs, the e-mail and the password](/img/captures/en/coordination/connexion.webp)

If you turned on **two-factor authentication (2FA, TOTP)** on your account, you are then asked
for a 6-digit code, with the magic link as with the password. Turning it on is a personal
choice, no Organization requires it.

[The Verification code screen: the 6-digit code from the authenticator app, and the backup code link](/img/captures/en/coordination/double-authentification.webp)

## Set up your account {#régler-son-profil}

Your name, your photo, your password, two-factor authentication and your devices.

1. **Click your name, top right, then Settings.**\
   The **My account** page opens. The menu on the left leads to its four sections.
2. **Change a setting.**\
   The name is saved when you leave the field or press Enter, the photo as soon as you have
   chosen it. **Saved** shows once the server has accepted the change. Otherwise, the reason shows
   under the setting.

**Example.** Claire Vernet turns on two-factor authentication before opening the massif
Operation.

:::reperes[The four sections]

- **Profile** Your photo, with **Change photo** and **Remove photo**, and your name. Members of
  your organizations and operations see the photo. Without one, your initials show.
- **Sign-in** **Password**, **Change…** opens a window: the current password, then the new one,
  at least 8 characters long. An account opened with a magic link sees **Set…**.
  **Two-factor authentication**, **Enable** asks for your password, then the code from your
  authenticator app. Keep the **Backup codes**, shown only once. Below them, the
  [Authorized applications](/app-coordination/applications-autorisees).
- **Devices** Each device signed in to your account, for example "Chrome on Linux" or "Field app
  on Android", with its last known activity, or else the date it signed in. The device you are
  using shows **This device**.
- **My data** **Download my data** (see below), **Count my visits** for this browser, and
  **Delete my account**, see the [FAQ](/ressources/faq#comment-supprimer-mon-compte-).

:::

**Sign out** cuts one device off. **Sign out the others** cuts off every other device, after a
confirmation. The device loses access at once. A phone erases the Field app's data
on its next contact with the server.

The **language** is changed with the language button, at the top of every page. The choice
applies to this browser.

### Download my data {#télécharger-mes-données}

A zip file with your account, your positions, your messages and your assignments.

1. **In My account, My data section, click Download.**
2. **Open the file `mes-donnees-faufil-<date>.zip`.**\
   Its `LISEZMOI.txt` file describes each file, in French.

**Example.** At the end of the season, Gaël Morin downloads a copy and finds every position and
message in it.

The zip holds:

- `profil.json`: name, email, account dates, whether two-factor authentication is on;
- `appartenances.json`: Organizations and Operations, with your role and the dates;
- `appareils-et-sessions.json`: sessions, devices registered for notifications, beacons;
- `affectations.csv`: Operation, Asset, start and end of each Assignment;
- `positions.csv`: your position readings;
- `messages.csv`: the messages you wrote, and the names of their attached files;
- `journal.csv`: the Log entries you wrote;
- `alertes-et-sorties.csv`: your SOS, your alerts and your Solo outings.

The file is built while it downloads: nothing is kept on the server. One download at a time per
person. If another one is running, or if the server is already building too many exports, the
message **An export is already running. Try again in a moment.** shows.

Files attached to messages are not in the zip, only their names. For an automatic Log entry,
only its code is given: its description can name another person.

## On a phone {#sur-un-téléphone}

Below 768 pixels wide, the pages outside an Operation fit on one column.

- The Organization shows at the top of the **Operations** page. Tap it to switch to another
  one. The button next to it opens the Organization menu: People, templates, hardware, identity,
  usage and settings.
- Open, in preparation and closed Operations form three lists, one under the other. Each card
  shows the status and the number of assets and people. **Create** opens the creation window.
- Tables become rows. The actions of a row are in its **⋯** menu.
- **My account** shows its four sections one under the other, with no menu on the left.
