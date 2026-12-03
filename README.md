# passepartout

Open Access art from The Met, on the Samsung Frame. A work stays up for three minutes, then the next one. The picture sits in a mat, with the artist, title, and date underneath.

Left goes back. Up shows the controls. Right goes forward. Down saves the work on screen, or removes it if it is already saved. Enter hides the label. Channel up fills the screen, cropping the picture so the mat disappears. The arrows then move around that picture, and the same arrow at the edge does its usual job. Channel down puts the mat back. The red button switches between the two. Play and pause hold the current work.

The green button does the same as down. The yellow button opens favorites. Left and right then move through the saved works only, outside the rotation. Enter leaves the one you are on up on the screen. Back returns to the rotation. The blue button, behind 123, adjusts the brightness: up and down change it, Enter puts back the default, and Back closes it. The volume buttons stay with the TV.

Public-domain European paintings, drawings, and prints, not only the highlights. Each time the app opens, that list is in a new order. While it is open the screen starts dimmer, closer to Art Mode. The TV's own brightness comes back when you leave. The screen stays on and the screensaver stays off until you leave the app. Armor, costume, and other objects are left out. The files stay on The Met's servers. The small preview comes up first, then the full image.

The package id is `Passprt001`, separate from Frame Home. Signing certificates live in `~/SamsungCertificate/FrameHome` and are not in this repo.

```bash
tizen build-web -- .
tizen package -t wgt -s FrameHome -- .buildResult
sdb connect <tv-ip>
tizen install -s <tv-ip>:26101 -n .buildResult/Passepartout.wgt
tizen run -s <tv-ip>:26101 -p Passprt001.Passeprt
```

In a browser, from this directory:

```bash
python3 -m http.server 8080
```

Then open `http://127.0.0.1:8080`. Add `?dwell=8000` to shorten the three minutes while you look.
