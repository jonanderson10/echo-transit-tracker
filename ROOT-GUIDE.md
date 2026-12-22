# Echo Show 8 (2nd gen) → LineageOS 18.1 + OpenKiosk (macOS)

**Applies to:** Echo Show 8 (2nd gen, 2021), model **A8H3N2**, codename **athena**,
MediaTek MT8183, Fire OS 7 (Android 9 base). Your unit reported
**Fire OS 7575.1 (PS75751/7860)**.

**Goal:** unlock the bootloader with R0rt1z2's `saiyaku-athena`, replace Fire OS with
unofficial LineageOS 18.1 (Android 11), install OpenKiosk, and point it at the transit
board in this folder.

> **Read this whole guide before starting.** This is an unofficial community unlock.
> It erases the Show and carries a real risk of permanently bricking it if interrupted
> or if low-level partitions are touched. The XDA threads are the source of truth and
> may be updated after this file was written. Keep the Show off Wi-Fi until the unlock
> finishes.

---

## 0. What you need

- Echo Show 8 (2nd gen), its **18 V power adapter**, and a **micro-USB cable that
  carries data**. Many micro-USB cables only charge — if the Mac never sees a serial
  port, try another cable. Plug the cable straight into the Mac, not through a hub.
- The Show's Wi-Fi **off** (done) and do not let Fire OS update.
- This Mac (Apple Silicon, Homebrew + Python 3 already installed).
- About 3 GB of free disk space (the LineageOS ROM alone is ~767 MB, plus the
  unlock package and APK).

Current status on this Mac: `python3` is installed, Homebrew is installed,
`adb` and `pyserial` were not installed yet.

### Links

- Unlock thread (read the first post and recent pages):
  <https://xdaforums.com/t/unlock-root-twrp-unbrick-amazon-echo-show-8-2nd-gen-2021-athena.4804958/>
  - Latest release at the time of writing: **`saiyaku-athena-v1.1.4.zip`** from the
    thread's attachments. Do not use older releases.
- LineageOS thread:
  <https://xdaforums.com/t/rom-unofficial-11-athena-lineageos-18-1-for-the-amazon-echo-show-8-2021.4805400/>
- LineageOS download (v0.1):
  <https://github.com/amazon-oss/releases/releases/tag/lineage-18.1-athena-v0.1>
  - File: `lineage-18.1-20261017-UNOFFICIAL-athena.zip`
  - SHA-256: `58177f69afffce3a9b5a331a01261a40b144b254f76a98993ba6448cb7a7866e`
- OpenKiosk APK (v1.0.1):
  <https://github.com/pedroberaldo87/open-kiosk/releases/download/v1.0.1/open-kiosk-1.0.1.apk>
- Stock Fire OS firmware archive (only if you ever want to go back):
  <https://ftvdb.com/echo/firmware/com.amazon.athena.android.os/>

### About your Fire OS build

The unlock thread's tested table in the first post covers builds up to
PS75751.7806N (the post says trailing `N` does not matter). Your **7575.1
(PS75751/7860)** is newer than that table, but v1.1.4 says *"This should work on every
Fire OS version"* — with higher brick risk on unlisted builds — and its own sample log
shows a successful run on `PS75751.7855N`. So it is expected to work. If the script
warns that your version is unsupported and asks whether to flash a vulnerable kernel,
read that prompt carefully and check the current thread before continuing. Do **not**
let Fire OS update.

---

## 1. Prepare the Mac

### 1a. ADB (for TWRP, pushing ROM/APK, and OpenKiosk permissions)

```sh
brew install --cask android-platform-tools
adb version
```

### 1b. Python virtual environment with pyserial (for the unlock script)

```sh
mkdir -p ~/echo-show-8-setup
cd ~/echo-show-8-setup
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install --upgrade pip pyserial
python3 -c "import serial; print('pyserial', serial.VERSION)"
```

Keep this venv activated whenever you run the unlock scripts. If you open a new
Terminal later, run `cd ~/echo-show-8-setup && source .venv/bin/activate` again first.

### 1c. Download the unlock package

In a browser on the Mac, open the XDA unlock thread and download
**`saiyaku-athena-v1.1.4.zip`** from the attachments at the bottom of the first post.
Put it in `~/echo-show-8-setup`, then:

```sh
cd ~/echo-show-8-setup
unzip -q saiyaku-athena-v1.1.4.zip
ls -la
```

You should now have a folder containing `meta-step.sh` and `unbrick-step.sh` (the
folder name can vary slightly). `cd` into it:

```sh
cd ~/echo-show-8-setup/saiyaku-athena*    # adjust if the extracted folder is named differently
ls -la
chmod +x meta-step.sh unbrick-step.sh
```

Do **not** run the script yet. Keep the Show unplugged.

---

## 2. Unlock the bootloader (`saiyaku-athena`)

1. Make sure the Show is **not** connected to USB or power, and Wi-Fi is off.
2. From the extracted saiyaku folder, with the venv active, run:

   ```sh
   ./meta-step.sh
   ```

   If it cannot open the serial port, try
   `sudo -E env PATH="$PATH" ./meta-step.sh` so the venv's Python is still used.
3. Read the disclaimer and type **`YES`** when prompted.
4. Connect the **micro-USB cable** to the Mac and to the Show's micro-USB port (on the
   back, next to the DC barrel power jack). **Then** plug the Show's 18 V power
   adapter in. The USB cable must be connected first, then power.
5. Wait. Do not unplug or close the terminal. It can take several minutes and more
   than one boot/attempt while the script catches the bootloader. A normal successful
   run prints lines like `Found port`, `Connected to meta_tst!`, `Let's rock!`,
   `Party time!`, then flashes `preloader`, `lk`, `recovery`, `tee1`, `spmfw`,
   `sspm_1`, `cam_vpu1..3`, and reboots to recovery.
6. **Stop when TWRP appears on the Show's screen.** That means the unlock worked.
   - From now on, **hold Volume Up while plugging in power** to boot TWRP.
   - **Hold Volume Down** while plugging in power for the hacked fastboot mode.
7. If it fails, loops, or won't boot: leave it plugged in and run the unbrick helper
   with the same USB-then-power sequence:

   ```sh
   ./unbrick-step.sh
   ```

   It talks to the preloader, restores the firmware partitions to a known-good state,
   and boots TWRP. If it failed before writing anything, Fire OS is untouched. If you
   are unsure what the output means, post the exact output in the XDA thread rather
   than guessing.

> **Never write `lk`, `preloader`, `tee1`/`tee2`, or other bootloader partitions
> yourself, and never interrupt a flash.** The unlock lives in those partitions; a
> bad write there can be permanent. Only flash normal ZIPs through TWRP.

---

## 3. Install LineageOS 18.1

Keep the Show connected to the Mac by USB. TWRP shows up as `recovery` in `adb`.

### 3a. Download the ROM

```sh
cd ~/echo-show-8-setup
curl -L --fail -o lineage-18.1-20261017-UNOFFICIAL-athena.zip \
  https://github.com/amazon-oss/releases/releases/download/lineage-18.1-athena-v0.1/lineage-18.1-20261017-UNOFFICIAL-athena.zip
shasum -a 256 lineage-18.1-20261017-UNOFFICIAL-athena.zip
```

The SHA-256 must be:

```
58177f69afffce3a9b5a331a01261a40b144b254f76a98993ba6448cb7a7866e
```

**Google apps are optional.** For a kiosk, skip them: OpenKiosk is a normal APK and
doesn't need Play Services, and the Show only has 2 GB RAM / 8 GB storage. If you
later decide you want Play Store, flash **MindTheGapps 11.0.0 ARM64** right after the
ROM, before first boot (link in the LineageOS thread).

### 3b. Flash in TWRP

Check the connection:

```sh
adb devices -l
```

You want the Show listed as `recovery`. If it isn't, on the Show hold **Volume Up**
while applying power until TWRP appears. Then do the steps below, either by touching
the Show's TWRP screen or with the `twrp` command from a shell (`adb shell twrp ...`):

1. **Wipe → Format Data**, type `yes`, confirm.
2. **Wipe → Advanced Wipe**: check **Dalvik / ART Cache, Data, System, Cache**, then
   swipe to wipe. (The LineageOS thread lists Data, System, Cache.)
3. Push the ROM to internal storage:

   ```sh
   adb push lineage-18.1-20261017-UNOFFICIAL-athena.zip /sdcard/
   ```

4. On the Show: **Install →** select
   `lineage-18.1-20261017-UNOFFICIAL-athena.zip` → swipe to flash.
   (If you decided to use MindTheGapps, flash its ZIP immediately afterwards.)
5. **Wipe → Format Data** again and confirm.
6. **Reboot → System**.

First boot takes a few minutes. When the LineageOS setup appears, join your Wi-Fi and
set the time zone. Use the Show's touchscreen (or `scrcpy` from the Mac if you want to
control it from the computer).

### What to expect on this LineageOS build

From the maintainer's XDA thread (v0.1, unofficial):

- SELinux is **permissive** — don't store sensitive accounts on this device.
- Deep sleep is intentionally disabled; it's meant to stay powered. Good for a wall
  display.
- The **Mute button also acts as the power button**.
- The system reports a fake battery that always shows 100%.
- Microphone audio has been reported as muffled on plain LineageOS; irrelevant for a
  transit board. If you later also want it as a Home Assistant voice satellite,
  [Kiosk Satellite's athena image](https://kiosksatellite.com/docs/echo-show-8-2nd-gen/)
  is the more tailored build.

If you ever want to return to Fire OS: download the stock `.bin` for athena from
FTVDB, rename it to `.zip`, push it to `/sdcard/`, and install it from TWRP (the unlock
thread covers this). Ask before doing it if unsure.

---

## 4. Install OpenKiosk and make it the launcher

OpenKiosk (`com.openkiosk`, by Pedro Beraldo) is an open-source Android kiosk browser:
it opens your URL fullscreen on boot, keeps itself in front with a watchdog, has
sleep/wake and dimming settings, and supports full device-owner lockdown. Requires
Android 9+ — LineageOS 18.1 is Android 11, so it works.

Make sure USB debugging is on: **Settings → About tablet → tap Build number 7 times →
Developer options → USB debugging**. Accept the RSA prompt on the Show when `adb`
connects.

### 4a. Download and install the APK

```sh
cd ~/echo-show-8-setup
curl -L --fail -O https://github.com/pedroberaldo87/open-kiosk/releases/download/v1.0.1/open-kiosk-1.0.1.apk
curl -L --fail -O https://github.com/pedroberaldo87/open-kiosk/releases/download/v1.0.1/SHA256SUMS
shasum -a 256 -c SHA256SUMS
adb install -r open-kiosk-1.0.1.apk
```

If `adb devices` shows `unauthorized`, unlock the Show screen and accept the debugging
prompt.

### 4b. Grant kiosk permissions and set it as Home

```sh
adb shell settings put global stay_on_while_plugged_in 7
adb shell locksettings set-disabled true
adb shell appops set com.openkiosk SYSTEM_ALERT_WINDOW allow
adb shell pm grant com.openkiosk android.permission.CAMERA
adb shell pm grant com.openkiosk android.permission.WRITE_SECURE_SETTINGS
adb shell cmd package set-home-activity com.openkiosk/.presentation.MainActivity
```

- `stay_on_while_plugged_in 7` keeps the screen on while on AC/USB/wireless.
- `locksettings set-disabled true` disables the lock screen.
- `SYSTEM_ALERT_WINDOW` is **required** so the watchdog can bring OpenKiosk back.
- `CAMERA` and `WRITE_SECURE_SETTINGS` are optional; camera is for presence wake,
  secure settings lets the watchdog manage lock-screen behavior.

### 4c. Optional full lockdown (device owner)

On a fresh LineageOS install with **no accounts added** (skip Google/Gmail sign-in),
you can make OpenKiosk device owner, which blocks Home, Recents and the status bar:

```sh
adb shell dpm set-device-owner com.openkiosk/.receiver.KioskDeviceAdminReceiver
```

**This cannot be undone without a factory reset** — the app can't be uninstalled while
it is device owner. If you're not sure yet, skip it: OpenKiosk still runs as a normal
Home app in immersive sticky mode plus its watchdog.

### 4d. Configure OpenKiosk on the Show

1. Open **Open Kiosk**.
2. Swipe in from the **left edge** to open the settings drawer.
3. **Playlist**: add your transit board URL (see section 5) as the only URL.
4. Set **Auto-refresh**, **Sleep & Wake** timeouts, and camera wake as you like. With
   one URL the app stays on that page.
5. Turn **Kiosk mode** on so it stays in front, opens on boot, and blocks Back.
6. Optionally set a PIN. Close the drawer.

---

## 5. Put the transit board online

The page is the `echo-transit-tracker` folder on this Mac.

### Local preview

```sh
cd ~/echo-transit-tracker
python3 -m http.server 8080
```

Open <http://localhost:8080> in a browser. If the Show is on the same Wi-Fi network,
you can temporarily browse to `http://<your-mac-ip>:8080` on the Show to test before
hosting it properly.

### Host it (recommended)

The page is fully static, so any of these works, and gives OpenKiosk a stable URL:

- **GitHub Pages** (in use): repo `jonanderson10/echo-transit-tracker`, served from
  `main` at <https://jonanderson10.github.io/echo-transit-tracker/>. Commit and push
  from `~/echo-transit-tracker`; Pages rebuilds in under a minute. Enable Pages under
  the repo's Settings → Pages → Source: Deploy from branch `main` / root.
- **Cloudflare Pages** or **Netlify Drop**: drag the folder onto the site and deploy.
- Don't expose your Mac to the internet just for this.

Put that URL into OpenKiosk's Playlist (section 4d). OpenKiosk's default auto-refresh
is 30 minutes, so the Show picks up board updates within half an hour (or right away
with a reload).

### Configure your routes

The board tracks four route + direction streams for **Boston St & Queen Anne
Ave N**: Route 4 Downtown (`3930`), Route 4 Seattle Pacific (`4370`), Route 13
Downtown (`4500`) and Route 13 Seattle Pacific (`4490`). The two Downtown rows
are permanently pinned to rows 1 and 2, swapping by soonest next bus, and row
3 is the soonest next Seattle Pacific bus from either route, swapping as buses
pass.
Each row shows the next bus big (with the two-arc live icon only when
real-time) and the following two buses for that direction as dimmer relative
minutes, each colored by that departure's own real-time vs timetable-only
status. Weather puts the precipitation graph on the left and the conditions
block (icon/temperature top row, right-aligned H/L, feels-like, AQI and UV
columns below) in the top-right corner. To change stops, run:

```sh
cd ~/echo-transit-tracker
python3 tools/find_stops.py 47.6386 -122.3567 0.6
```

Then edit `rows` in `config.js` (each row is one route + direction; details in
`README.md`).

---

## 6. Quick troubleshooting

| Symptom | What to try |
| --- | --- |
| `meta-step.sh` never finds the Show | Use a known data-capable micro-USB cable, plug directly into the Mac, USB first then power. Check `ls /dev/cu.*` while it boots. Try `sudo -E env PATH="$PATH" ./meta-step.sh`. |
| Exploit loops or Show won't boot | Don't panic and don't unplug the USB. Run `./unbrick-step.sh`, same USB-then-power order. If it keeps failing, post output in the XDA thread. |
| TWRP won't open | Unplug power, hold **Volume Up**, plug power back in, keep holding until TWRP appears. |
| `adb devices` empty in TWRP | Use a data cable; TWRP has no ADB over Wi-Fi. Toggle MTP/ADB or reconnect USB. |
| Setup wizard loops / no keyboard | Use the on-screen setup; a USB keyboard via OTG works if needed. Or use `scrcpy` from the Mac. |
| Page shows OFFLINE | Check the Show's Wi-Fi; check `https://tt.horner.tj/feeds` from a browser; the API rate-limits at 60/min and 10/sec. Wait 30 s. |
| Screen never sleeps / sleeps at wrong time | Adjust **Sleep & Wake** in OpenKiosk's left drawer. |

---

## 7. Order of operations checklist

- [ ] Keep Show Wi-Fi off and unplugged from power/USB.
- [ ] Install `adb` and create the Python venv with `pyserial`.
- [ ] Download `saiyaku-athena-v1.1.4.zip` from the XDA thread and extract it.
- [ ] Run `./meta-step.sh`, type `YES`, connect USB then power; wait for TWRP.
- [ ] Download + verify `lineage-18.1-20261017-UNOFFICIAL-athena.zip`.
- [ ] In TWRP: Format Data → Advanced Wipe → push ZIP → Install → Format Data → Reboot System.
- [ ] Set up LineageOS, enable Developer options + USB debugging.
- [ ] Download + verify + install `open-kiosk-1.0.1.apk`.
- [ ] Run the `adb shell` permission/home commands.
- [ ] Configure OpenKiosk with the hosted transit board URL.
