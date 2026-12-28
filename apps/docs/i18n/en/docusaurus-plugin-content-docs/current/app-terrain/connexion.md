---
app: true
sidebar_position: 2
title: Sign in
icon: log-in
description: Join an Operation from your phone.
motsCles: [password, forgot password, forgotten password, login]
share_title: "Sign in to the Field App"
share_description: "Get in with a QR code or an account, and choose your Organization's server."
---

# Sign in to the Field App

## The simplest way: a QR code {#le-plus-simple--un-qr-code}

With the QR code from coordination, you get in without a password. See
**[Invite](/equipe/inviter#rejoindre-avec-un-qr-code)**.

## Choose the server :pastille[Auto-hébergement] {#choisir-le-serveur}

The device is connected to **one server at a time**: the Faufil managed offering, or a
**self-hosted box**. For a box, tap **Use another server**, then:

- **Local box** for a box on the local network, with its IP address;
- **My server** for a server on the Internet, with its `https://` address.

Then tap **Use this server**.

[Choose server: My server ticked, the address faufil.exemple.org, then Use this server](/img/captures/en/terrain/changer-de-serveur.webp)

Changing server registers the device again, and so its
[notifications](/app-terrain/notifications).

## Two ways to sign in {#deux-méthodes-de-connexion}

At the top of the screen, choose **Password** or **Magic link**.

:::reperes

- **Magic link** Enter your email. A sign-in link is sent to you, and the screen shows the
  address. Open it on the phone to start the session. **Resend the link** becomes available
  after a minute; **Change address** goes back to the email field. The email you typed stays
  when you switch between **Password** and **Magic link**.
- **Password** Enter your email and password. **Forgot password?** leads to the reset: your
  email, then a new password.

:::

[The sign-in screen: Password or Magic link, then the theme choice and the version at the bottom](/img/captures/en/terrain/connexion.webp)

## Choose the theme {#choisir-le-thème}

At the bottom of the sign-in screen, choose **System**, **Light** or **Dark**. The choice
applies at once and stays after you sign in. You find it again in **More**.

The app version is shown below it.

## When the Operation is closed {#quand-lopération-est-clôturée}

As soon as the Operation is closed, the Field App stops tracking your position and shows an
"Operation closed" banner. You have nothing to do.

## Two-factor authentication (2FA) {#double-authentification-2fa}

If it is turned on, a challenge screen appears after you sign in, with a password or with a
magic link. It offers two modes:

:::reperes

- **A TOTP code** From your authenticator app (Google Authenticator, Aegis…).
- **A backup code** With the **Use a backup code** link.

:::

[The challenge screen: the Verification code field, then Use a backup code](/img/captures/en/terrain/code-de-verification.webp)

## Manage / delete your account {#gérer--supprimer-son-compte}

In **More**, you **see** your account (Organization, role, server, versions) and you can
**sign out**. The only change you can make to your profile is the photo, see
[Add or change your photo](/app-terrain/utilisation#mettre-ou-changer-votre-photo).

**Account deletion** happens directly in the app, from **More › Account and data**.
See [How do I delete my account?](/ressources/faq#comment-supprimer-mon-compte-).

:::tip
The magic link opens directly in the app if it is installed. If it opens the browser, go back
to the app and try again from the same phone.
:::
