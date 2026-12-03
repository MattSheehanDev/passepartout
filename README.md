# passepartout

Open Access art from [The Met](https://www.metmuseum.org/hubs/open-access), for a Samsung TV.

A painting, drawing, or print stays up for three minutes, then the next one. It sits in a mat, with the artist, title, and date underneath. The pictures are public-domain works from European Paintings and from Drawings and Prints. Each time the app opens, that list is in a new order. A smaller preview comes up first, then the full image. The files stay on The Met's servers.

While the app is in front, the screen starts a little dimmer, stays on, and the screensaver stays off. The television's own brightness returns when you leave.

## Remote

Left and right move to the previous and next work. Up shows a guide to these buttons. Down saves the work, or removes it if it is already saved. Enter hides the label. Play and pause hold the work that is up.

Channel up fills the screen, cropping the picture so the mat disappears. The arrows then move around that picture, and the same arrow at the edge does its usual job. Channel down puts the mat back. The red button switches between the two.

The green button saves and removes a favorite, the same as down. The yellow button opens favorites. Left and right then move through the saved works only. Enter leaves the one you are on up on the screen. Back returns to the rotation.

On a Frame remote, press 123 to show the color buttons. Blue adjusts the brightness: up and down change it, Enter puts back the default, and Back closes it. The volume buttons stay with the television.

## In a browser

From this directory:

```bash
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080`. Add `?dwell=8000` to shorten the three minutes while you look. The screen dimming, the screensaver, and the wake lock need the television.

## On a Samsung TV

Install [Tizen Studio](https://developer.tizen.org/development/tizen-studio/download), put the TV in developer mode, and sign the package with your own certificate profile.

```bash
tizen build-web -- .
tizen package -t wgt -s <certificate-profile> -- .buildResult
sdb connect <tv-ip>
tizen install -s <tv-ip>:26101 -n .buildResult/Passepartout.wgt
tizen run -s <tv-ip>:26101 -p Passprt001.Passeprt
```

The application id is `Passprt001.Passeprt`.
