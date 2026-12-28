# Licensing

All of Faufil is free software under the GNU AGPL, including the features meant for
companies. What is sold is the service around it: managed hosting, support and other
services. This document is the practical companion to that ADR: where it
states the *decision*, this page tracks the *current state* and the concrete licence
texts.

## Today

The code is under the root [`LICENSE`](LICENSE):
**GNU Affero General Public License v3.0 or later** (`AGPL-3.0-or-later`), since
2026-09-15 (previously MIT). No feature is published under another licence.

The public documentation is under **Creative Commons Attribution-ShareAlike 4.0
International** (`CC-BY-SA-4.0`), since 2026-12-25. This covers the pages
(`apps/docs/docs`, `apps/docs/i18n`), the screenshots and the videos of the
documentation. The code of the documentation site (configuration, components, scripts,
styles) stays under the AGPL. So does the help built into Faufil Terrain
(`apps/field/src/lib/help`): it is made from those pages and ships with the app, so it is
distributed under the app's licence. The scope and the licence text are in
[`apps/docs/LICENSE.md`](apps/docs/LICENSE.md).

Third-party fonts, icons and map backgrounds, including those visible in the screenshots,
keep their own licence ([`NOTICE.md`](NOTICE.md)).

What the AGPL means in practice:

- Anyone — an NGO, a rescue service, a public authority, a company — may use, install,
  modify and redistribute Faufil, free of charge, for any purpose, including commercial
  hosting or support services.
- Anyone who **modifies** Faufil and lets users interact with it over a network (a
  hosted service, an internal deployment used by others) must make the modified source
  available to those users under the same licence. Running unmodified Faufil needs
  nothing.
- A closed, proprietary fork is therefore not possible. That is the point.

The name and logo are **not** covered by either licence. A trademark policy will be
published separately.

Third-party components and data are listed in [`NOTICE.md`](NOTICE.md). One of them
is **proprietary**: the field app (`apps/field`) depends on the Transistorsoft
background geolocation SDK, which is not under the AGPL. A release build needs a
Transistorsoft licence key that you buy yourself; the repository ships none. The server,
the command centre and the shared packages do not depend on it.

### Field App: proprietary SDKs and app stores

The Field App is linked to closed components (Transistorsoft's `TSLocationManager`,
Google Play Services) and shipped through the App Store and Play Store, which the
plain AGPL does not explicitly allow. An additional permission under AGPL section 7 is
being prepared to address both points. **It is not in force**: `LICENSE` is unchanged
and carries no exception until counsel validates the text.

## Contributions

One thing is asked of contributors (`CONTRIBUTING.md`): a
**DCO** sign-off on each commit (`git commit -s`). Contributors keep their copyright.
A contribution to the code is licensed under the AGPL only. A contribution to the pages
of the documentation, its screenshots or videos is licensed by its author under both
CC-BY-SA 4.0 and the AGPL v3.0 or later: the pages are published under CC-BY-SA 4.0,
and the field app's built-in help, made from those pages, under the AGPL. The sign-off
on such a commit gives both licences (`apps/docs/LICENSE.md`). Consequences:

- contributed code cannot be published under any other licence without its author's
  consent;
- an additional permission under AGPL section 7, for the Field App,
  must be in force before the first external contribution is merged, otherwise every
  author would have to agree to it.

## What is paid for

- **Managed hosting**, run by the project: free for small associations, paid for
  companies. Prices and thresholds are not set yet.
- **Support and services.**

Commercial use is handled in the pricing, not in the licence: anyone may also host Faufil
themselves, free of charge, under the AGPL. `Organization.tier` (`FREE`, `PAID`, `TRIAL`)
exists for the hosted offer and its trial; it does not change the licence of any code.

## Trademark

A trademark policy will be published separately.
An application for the word mark "Faufil" was filed with INPI (France) on 2026-12-22.
It is pending, not registered yet.
