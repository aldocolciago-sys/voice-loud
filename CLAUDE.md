# Voice Loud

App web in un solo file (`index.html`, nessuna libreria) per analizzare la voce cantata in tempo reale. Pubblicata con GitHub Pages dal branch `main`: ogni push su `main` va online.

## Regola: test prima di ogni modifica pubblicata
- Prima di ogni commit su `main` esegui `npm test` e pubblica solo se passa tutto. Se Chromium di Playwright non è installato, usa `CHROME_PATH=/usr/bin/google-chrome npm test`.
- Ogni nuova opzione, pulsante o misura deve avere il suo test in `tests/page.test.js` (o `tests/browser.test.js` se serve un browser vero). Ogni difetto corretto deve avere un test che lo avrebbe trovato.
- Non indebolire o saltare un test per farlo passare: se una soglia cambia, cambia il test insieme al motivo nel messaggio di commit.

## Come sono fatti i test
- `tests/synth.js`: voci sintetiche con caratteristiche note (pulita, falsetto, twang, belt, soffiato, distorta, vibrato, e distorsioni "strette" con nota instabile, volume che crolla o rumore irregolare per il rilevamento della spinta). Verificano che l'app si comporti come progettato, non che le soglie siano giuste per la voce reale di Aldo.
- `tests/static.test.js`: manifest, icone, service worker, presenza di `anatomia.html`.
- `tests/dsp.test.js`: nota (YIN) e formanti (LPC) su segnali noti.
- `tests/page.test.js`: ogni pulsante e opzione in jsdom con microfono, file e registratore simulati.
- `tests/browser.test.js`: Chrome vero con microfono finto (file WAV), schermo da telefono 360px e 390px, registrazione vera, download, salvataggio in IndexedDB, vista anatomica incorporata, apertura senza rete, layout a 1280px.
- La pagina espone `window.VoiceLoud` (stato e funzioni di analisi) solo per i test.

## Modalità lezione
- Aldo la userà gratis con i suoi futuri allievi (scopo didattico). Se diventasse a pagamento vanno riviste le tarature su dati non commerciali.
- `LES` è la lezione in corso: finché c'è, nulla deve finire nei dati di Aldo (storico, percorso, risultati, tarature). Ogni nuova funzione che salva qualcosa di personale deve controllarlo.
- Allievi e lezioni stanno in localStorage `vl-allievi`, l'audio nell'archivio `recs`; `myRecs()` esclude le registrazioni degli allievi.
- I compiti viaggiano nel link (`#compiti=`), senza nome dell'allievo; `hwParse` accetta solo valori conosciuti.

## Vista anatomica
`anatomia.html` è una copia di `/mnt/project-files/vista-anatomica/index.html`, mantenuta da un altro thread del progetto. Per aggiornarla ricopia quel file; l'app la carica come `anatomia.html#embed` e la pilota con `VoceVista.set` / `VoceVista.rest`.

## Utente
Aldo, baritono, interessato alla voce distorta grunge. Usa l'app dal telefono. Scrive in italiano. Notazione predefinita italiana con La3 = 440 Hz.
