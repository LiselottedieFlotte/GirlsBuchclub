# Hardcover & Heartbreaks – Buchclub-Seite

Private Seite für Alicia, Theresa und Lisa: nächstes Treffen (mit Kalender-Export), Lostopf für Buchvorschläge, Bibliothek mit Covern und Bewertungen.

Live (nach dem Einrichten): https://liselottedieflotte.github.io/GirlsBuchclub/

## Einrichten

### 1. Firebase-Projekt (einmalig, ca. 10 Minuten)
1. https://console.firebase.google.com → **Projekt hinzufügen** → Name z. B. `buchclub`. Google Analytics **aus**.
2. **Build → Authentication → Los geht's → Anmeldemethode → E-Mail/Passwort** aktivieren.
3. Unter **Authentication → Nutzer** drei Nutzer anlegen (E-Mail + Passwort), je einen für Alicia, Theresa und Lisa. Zugangsdaten per Messenger weitergeben.
4. **Build → Firestore Database → Datenbank erstellen** → Standort `eur3 (europe-west)` → **Produktionsmodus**.
5. In Firestore den Tab **Regeln** öffnen, den Inhalt von `firestore.rules` einfügen, die drei Platzhalter-Mailadressen durch die echten ersetzen, **Veröffentlichen**.
6. **Projekteinstellungen (Zahnrad) → Allgemein → Meine Apps → Web (`</>`)** → App registrieren (Firebase Hosting **nicht** anhaken). Die angezeigte `firebaseConfig` in `js/firebase-config.js` eintragen.
7. Optional: **Authentication → Einstellungen → Nutzeraktionen** → „Erstellen (Registrierung) aktivieren“ ausschalten.

### 2. GitHub Pages
Repo → **Settings → Pages** → Source: *Deploy from a branch* → Branch `main`, Ordner `/ (root)` → Save. Nach ca. 1 Minute ist die Seite online.

### 3. Erster Login
Seite öffnen, mit der eigenen E-Mail anmelden, Namen eingeben. Auf dem Handy: „Zum Home-Bildschirm hinzufügen“.

## Aufbau
Siehe `CLAUDE.md` (Regeln) und das Konzept im claude.ai-Projekt.
