# `@faufil/meshcore`

Everything specific to MeshCore beacons, in plain TypeScript, with no React Native and no
database: the companion protocol, the settings of the two networks, the comparison of
settings, setting up a beacon for an Opération and putting its settings back, the battery
estimate, and when to send what (rhythms,
SOS repeats, airtime). It talks to a beacon through a byte pipe (`BeaconTransport`: send
bytes, and `receive` each notification). The phone's Bluetooth lives in
`apps/field/src/lib/meshcore/`, the only folder that may import `react-native-ble-manager`.

## Where to change what

- **A frequency or a radio setting of a network**: `NETWORKS` in `src/radio.ts`. Each
  network sets all five values (frequency, bandwidth, spreading factor, coding rate, relay):
  two beacons set differently do not hear each other.
- **A region**: `REGION_KEYS` in `src/radio.ts`. The key is the first 16 bytes of
  SHA-256 of `#<name>`; `src/radio.test.ts` recomputes it.
- **A command or a response**: `CMD`, `RESP`, `encode` and `decode` in `src/protocol.ts`.
  The command codes stay in this package, a test in `apps/field` refuses them elsewhere.
- **The order of commands, a timeout, reading a beacon**: `src/client.ts`.
- **A beacon model**: the model is read from the beacon (`deviceInfo`), nothing is listed
  per model yet. The battery curve is in `src/battery.ts`.
- **Setting up a beacon for an Opération**: `src/setup.ts`. `planSetup` compares the beacon
  with the Opération (frequency, relay, region, channel, public position) and lists only what
  changes; `configureBeacon` writes those changes, `restoreBeacon` puts back the settings saved
  before. The region is the beacon's default flood scope (command 63, saved on the beacon);
  firmware too old to read it cannot join the public network. The beacon never shares its
  position in its advert (`setAdvertLocation`).
- **A rhythm**: `src/schedule.ts`. The position rhythm comes from the Connecteur (5 minutes,
  `DEFAULT_POSITION_INTERVAL_MS`); `MIN_POSITION_INTERVAL_MS` holds the floor of each network
  (2 minutes on ours, 15 on the public one). The repeats of a SOS are in `SOS_REPEAT`, the
  30 minutes a teammate without internet counts as heard in `OFFLINE_TEAMMATE_HEARD_MS`, and
  the order of what leaves in `RANK`.
- **The radio packet** (version, Opération short id, whole signed records, 165 bytes at most,
  SOS then status, position, message): `src/packet.ts`. The record itself is in
  `@faufil/domain` (`sms/sms-record.ts`), since the SMS carries the same one.
- **Airtime and the 10 % limit**: `src/airtime.ts`. The packet size MeshCore adds around our
  data is `channelPacketBytes`, an estimate.

`nextSend` in `src/schedule.ts` says what leaves now. It takes the time as a parameter and
never reads the clock. The app saves the queue with `saveRadioQueue` and reads it back with
`readRadioQueue` when it starts again. Without internet everything goes: SOS at once, then
replies and status, messages, and one position per rhythm. With internet only the server's
replies go, plus a team message when a teammate without internet was heard lately. In Pause
only the SOS goes; the rest waits, and positions are dropped.

`pnpm --filter @faufil/meshcore test` runs the tests.

## Sources

- Companion protocol: <https://docs.meshcore.io/companion_protocol/>
- Airtime: Semtech SX1276 datasheet §4.1.1.7 and AN1200.13 « LoRa Modem Designer's Guide ».
- `examples/companion_radio/MyMesh.cpp` and `src/helpers/RegionMap.cpp` of
  <https://github.com/meshcore-dev/MeshCore> (MIT licence).
