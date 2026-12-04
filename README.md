# Voice Loud

App web per vedere in tempo reale come usi la voce cantando: nota e intonazione, volume, spettrogramma, armoniche, formanti, vibrato, sezione schematica del tratto vocale e stima del tipo di voce (petto, misto, testa, falsetto, belting, twang, distorsione…).

Un solo file `index.html`, nessuna libreria. Funziona nel browser del telefono: apri la pagina pubblicata con GitHub Pages e consenti il microfono.

Le stime su muscoli, laringe e tipo di voce sono euristiche calcolate dall'audio, non misure dirette.

## Test

`npm ci && npx playwright install chromium && npm test` esegue tutti i test: analisi (nota, formanti), ogni pulsante e opzione della pagina con microfono simulato, e un Chrome vero con microfono finto e schermo da telefono. Girano da soli su GitHub a ogni modifica (scheda Actions).
