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

Everything runs on the phone. Photos, records and names stay in that browser and are not uploaded. Setup can be copied to another phone with a file from the Setup screen.

## Put it on an iPhone

1. Open the website in Safari.
2. Tap Share, then Add to Home Screen.
3. Open it from the new icon and allow the camera.

The home screen app and Safari keep separate records, so always use the icon.

## Files

- `index.html`, `style.css`, `app.js`: the screens. Wording and the eye checks are at the top of `app.js`.
- `vision.js`: the box and tube checks, and label matching.
- `ocr/`: the label reader. See `ocr/README.md`.
- `sw.js`: lets the app work without internet. Change `VERSION` whenever any file changes, or phones keep the old one.

There is no build step. To try it on a computer, run `python3 -m http.server` in this folder and open `http://localhost:8000`.
