# Shipment photo check

A phone app for checking heat shrink tube before it goes to a customer. The camera opens for the box, the label and the tube in turn. The phone marks anything that looks unusual, and a person decides Good or Problem.

## How it checks

| Step | What the phone does |
| --- | --- |
| Box | Compares the photo with earlier photos marked good |
| Label | Reads the text and compares it with the words saved for that tube |
| Tube | Looks for nicks, bulges, surface marks and badly cut ends |

A problem with the tube gives **Do not ship**. A problem with the box or label gives **Fix it, then check again**.

The checks are a second pair of eyes, not a replacement for looking. They were tuned on computer-drawn pictures, so expect false alarms and misses until they are adjusted with real photos.

## Privacy

The checking runs on the phone. By default photos, records and names stay in that browser and are not uploaded.

## Sharing between phones (optional)

A family can share checks through its own free Firebase project. Setup, Share with my family gives the steps.

- Everything is encrypted on the phone (AES-GCM, 256 bit) before it is sent. The storage service sees only locked data, sizes and times.
- The key is only in the family code, which is shown as a QR code and never sent to a server. Anyone who has the code can read, add and delete checks, so treat it like a house key.
- The Firestore rules allow only the family's own hidden folder. The app refuses to turn on if the storage is open to strangers.
- This repository contains no project ID, key or code. Never commit one.
- Checks work without internet and are sent later. Photos on other phones load when a check is opened.
- To shut out a lost phone, clear Setup on every phone with Stop sharing, make a new Firebase project, and set up sharing again.

## Put it on an iPhone

1. Open the website in Safari.
2. Tap Share, then Add to Home Screen.
3. Open it from the new icon and allow the camera.

The home screen app and Safari keep separate records, so always use the icon.

## Files

- `index.html`, `style.css`, `app.js`: the screens. Wording and the eye checks are at the top of `app.js`.
- `share.js`: sharing between phones.
- `vision.js`: the box and tube checks, and label matching.
- `lib/`: jsQR 1.4.0 (Apache License 2.0) reads the family code, and qrcode-generator 1.4.4 (MIT License) draws it.
- `ocr/`: the label reader. See `ocr/README.md`.
- `sw.js`: lets the app work without internet. Change `VERSION` whenever any file changes, or phones keep the old one.

There is no build step. To try it on a computer, run `python3 -m http.server` in this folder and open `http://localhost:8000`.
