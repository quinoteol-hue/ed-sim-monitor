# ED Sim Monitor

Emergency department simulation monitor in the browser.

- **Controller** (phone): obs, rhythm, presets, gradual changes, NIBP, releasing X-rays/CTs/ECGs, event log.
- **Monitor** (tablet): live ECG / pleth / capnography, numerics and alarms. Results can also open here.
- **Results** (computer or TV): PACS-style viewer for released results. Nothing shows until you release it.
- **Defib** (on the monitor tablet): switch it from the controller's Defib tab. The tablet becomes the front of a HeartStart-style defibrillator (therapy knob, Sync, Charge, Shock, pacer soft keys) that learners use themselves; the controller sets what happens after a shock and the pacing capture threshold.

Start a session on the controller phone, then scan the QR codes (or type the 6-character code) on the other devices. Several groups can run sessions at the same time.

Live sync uses Firebase Realtime Database (free Spark plan) with anonymous sign-in. The image library stays on the controller phone; an image is only sent when released and is deleted when the session ends. **Use anonymised images only.**

Settings: `config.js` (Firebase web config — public by design; the database rules protect the data).
