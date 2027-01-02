# Voice Loud

App web in un solo file (`index.html`, nessuna libreria tranne Firebase Auth e Firestore caricati da gstatic per login e ruoli) per analizzare la voce cantata in tempo reale. Pubblicata con GitHub Pages dal branch `main`: ogni push su `main` va online.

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

## Due porte e impaginazione
- Scelta di Aldo (29 dic 2026): schermata iniziale "Cosa fai oggi?" con due porte, **Mi alleno** (ciano, canta il proprietario) e **Insegno** (corallo, canta un allievo). Nel codice restano `area` = `studio` | `lezioni` (localStorage `vl-area`). Non rimettere le stesse tab nelle due porte.
- `setArea` è l'unica funzione che cambia porta; `areaOk` dice chi può aprirla (vale anche per l'area salvata all'apertura). Durante una lezione non si cambia.
- Schermate (`scr`, attributo `data-scr` su `<html>`): `home` (`#home`), `menu` (`#menu`: `#m-al` attività di Mi alleno, `#m-in` elenco allievi con `#ladd`), `stu` (`#m-st`, scheda dell'allievo), `act` (attività: `.hero`, `#tabs`, `main`, `#dock`). `go` avanza, `up` torna indietro, `show` disegna; la cronologia del browser le segue. Uscendo da `act`, `quit` ferma microfono, esercizi e ascolti: ciò che suona o registra va fermato lì.
- `curTab` è la vista dentro `act`. In Mi alleno `#tabs` mostra solo le quattro viste di Canta (`CANTA`); Esercizi, Respiro, Confronto e Voice test sono attività dell'elenco (`data-act`), I miei progressi è il pannello `#histp`. In lezione le altre viste compaiono solo con "Altri strumenti" (`ltools`). `head` aggiorna titoli, colori e viste visibili.
- `#lsel` è un select nascosto che tiene l'allievo scelto.
- `altrui()` è vero in Insegno e durante una lezione: ogni funzione che salva o usa dati personali deve controllarlo. In Insegno `#comp`, `#wu`, `#path` e ciò che ha classe `own` sono nascosti.
- Telefono: una colonna. Da 900px due colonne. Da 1200px nota fissa a sinistra e tre colonne; Canta (Nota) e la lezione in corso devono stare in una schermata senza scorrere (test in `browser.test.js`). Una nuova sezione con classe `wide` occupa tutta la riga se non le si assegna un posto.

## Modalità lezione
- Aldo la userà gratis con i suoi futuri allievi (scopo didattico). Se diventasse a pagamento vanno riviste le tarature su dati non commerciali.
- `LES` è la lezione in corso: finché c'è (e in tutta la porta Insegno, vedi `altrui()`), nulla deve finire nei dati di Aldo (storico, percorso, risultati, tarature).
- Allievi e lezioni stanno in localStorage `vl-allievi`, l'audio nell'archivio `recs`; `myRecs()` esclude le registrazioni degli allievi.
- I compiti viaggiano nel link (`#compiti=`), senza nome dell'allievo; `hwParse` accetta solo valori conosciuti. Scelta di Aldo (29 dic 2026): nessuna apertura senza login, autorizza lui ogni allievo, dalla sezione Utenti.

## Importare audio e video
- `audioOf(file)` è l'unica porta per i file scelti da chi usa l'app (`#file` nello Storico, `#sfile` nella scheda dell'allievo, `#cffile` nel Confronto): restituisce l'audio decodificato e il blob da salvare. Le immagini di un video non si salvano mai.
- MP4 e MOV: `mp4Audio` legge solo l'indice e i pezzi AAC con `slice`, quindi un video da gigabyte non finisce in memoria; massimo `AU.max` secondi (10 minuti). Tutto il resto lo decodifica il browser, fino a `AU.big` byte; l'audio di un video WebM si salva come WAV.
- `importa` decide a chi va il file prima di leggerlo. In Insegno va all'allievo: `imp` nella lezione (`{r,n,d}`), `solo` se la scheda è nata solo per quel file. Le registrazioni importate hanno il campo `nome`.
- Un file importato conta nei progressi solo se chi canta lo sceglie (Aldo, 31 dic 2026): casella `#imst` all'importazione (ricordata in `vl-impst`), `#ansto` nell'Analisi. I dati stanno in `vl-imp` (`IMP`, `impSet`), separati da `days`; `dayAll(k)` li somma solo per grafici e testi dello Storico. Carico di oggi, limiti e Percorso usano `days` e non li vedono. Il giorno è quello dell'importazione. Mai per gli allievi.
- Taglio (richiesta di Aldo, 31 dic 2026): solo file importati, dall'Analisi (`#cutb`, `#cut`). Il file nell'archivio resta intero; `tieni` = tratti da tenere in secondi del file originale, `dur0` = durata originale, `dur` = ciò che resta. Chi legge l'audio di una registrazione deve usare `bufOf(r)`, mai decodificare `r.blob`. Tagliando si butta `an`, e i progressi seguono la nuova analisi. Scarica prepara un WAV già tagliato.
- I file in `tests/media` sono fatti con ffmpeg dalla voce sintetica. I test dell'importazione vogliono Chrome vero (`CHROME_PATH`, anche su GitHub Actions): il Chromium di Playwright può non avere il codec AAC. Provato solo in Chrome: Safari non è mai stato provato.

## Analisi completa
- Pannello `#anp`, modulo prima della copia di sicurezza in `index.html` (`VoiceLoud.an`), aperto con `anHook.open(registrazione)`: dai pulsanti Analisi (Storico, scheda dell'allievo, riascolto), da `#anlast` dopo una registrazione, e da solo dopo un'importazione in Mi alleno. Mai durante una lezione o mentre si registra.
- `calc` usa la stessa `ana` del Confronto e gli stessi punteggi dal vivo (`scores`, `tyOn`); `tagger` ripete finestra e tenuta di `settle`: se cambiano lì vanno cambiate anche qui. I timbri usano la nota presa dal vivo (le tarature sono fatte così).
- Le note no: `pitch` (SWIPE' più percorso continuo) le ricalcola su tutta la registrazione, perché con la voce distorta la nota dal vivo salta sulle sotto-armoniche (caso reale del 31 dic 2026: urlo a Do♯4 letto come Fa♯2, estensione zero). `merge` unisce nota e momenti con voce. Verificato sui 45 file di `esempi/` con le note attese in `esempi.json` (campi da/a). Dal vivo il difetto c'è ancora.
- Riascoltando una registrazione già analizzata, `segui` mette in `S.m` la nota dell'analisi: nota grande, linea che scorre, spettro e anatomia devono dire la stessa cosa di Analisi e Rapporto (Aldo, 1 gen 2027: «incoerente», il Si4 di prima appariva come Re6). I timbri usano ancora la nota dal vivo. Verificato che sono falsi gli acuti dal vivo e non l'analisi: in 13 punti su 13 del brano c'è la fondamentale della nota dell'analisi.
- Code dopo la voce (Aldo, 31 dic 2026: un Sol5 falso dopo la parola di uno speaker): in `merge` un tratto che comincia con un salto, parte 10 dB sotto la voce di prima e si spegne fino al silenzio non è una nota. Provato sul brano di Aldo (non è nel repository) e sui 45 esempi: estensioni identiche.
- Urli coperti di rumore (Aldo, 31 dic 2026: un Si4 tenuto 7 s letto Si4, Re♯5 e La4): la nota finiva sul bordo del rumore attorno a 1-1,2 kHz, e la regola dell'ottava dubbia la abbassava di 12. `righe` ricontrolla i tratti sopra il Fa4 (698 Hz) sullo spettro medio di 0,65 s, dove restano solo le armoniche vere. Verificato con una misura indipendente (righe a 497, 995 e 1495 Hz) sul brano di Aldo, che non è nel repository; i 45 esempi e gli altri due file di Aldo non cambiano.
- Ultimo controllo (`conferma`, 1 gen 2027, da un video di Aldo che non è nel repository): un La4 finale tenuto letto Re4 (sotto-armonica a un terzo) e un Fa5 nato dal soffio dopo la voce. Il risultato cambiava anche spostando il file di pochi millesimi di secondo: un caso dubbio va provato a più sfasamenti e a 44,1 e 48 kHz. Sui 45 esempi e su Cochise non cambia nulla, tranne un falso Mi5 tolto in `rock-sister-3`.
- L'estensione conta anche le note toccate senza fermarsi (`glide`), non solo quelle tenute 0,4 s. `t.r` la passa a `tsum`, così Storico e riascolto dicono la stessa cosa.
- Scheda, grafici ed elenco devono dire la stessa cosa (Aldo, 31 dic 2026: "dati non coerenti"): una nota fuori da `o.range` diventa null in `t.m` e il momento è segnato in `t.u` (voce sì, nota no).
- Schermata (Aldo, 31 dic 2026: «non si capisce niente» con due grafici, nessun lettore e taglio introvabile): un solo grafico (`#can`), un solo gruppo di comandi. Con l'Analisi aperta `#dock` sparisce e in fondo c'è il lettore `#anpl` (`#anr` posizione, play/pausa, stop, ±5 s, nota in quel punto). Chiudendo, l'ascolto finisce (`P.an`). Non aggiungere altri lettori o cursori.
- `drawTrk` mostra `zw` secondi (10, 30 o 0 = tutto) attorno a `mt`; quando in un punto dello schermo cadono molti istanti disegna la nota di mezzo, mai una riga che unisce ogni istante. Il taglio è il pulsante `#cutb` sopra il grafico, con le maniglie sul grafico stesso.
- Viste (`VS`): Riepilogo, Rapporto e Brano (vedi sotto), Spettro, Anatomia (richiesta di Aldo del 31 dic 2026: vedere anche spettrogramma e anatomia senza riascoltare). Spettro e Anatomia mostrano il momento `mt`, scelto col lettore, coi pulsanti o toccando lo spettrogramma, e seguono l'ascolto. `heavy` salva i dati di ogni momento (`QK` misure, spettro, curva dei formanti, spettrogramma); in IndexedDB stanno nel Blob `an.z` (`pack`/`unpack`) per non appesantire l'elenco. I disegni sono quelli dal vivo (`drawFreq`, `drawVowel`, `misure`, `anatPose`) con i dati passati come argomenti: una sola versione da mantenere. Il palato molle non si stima da una registrazione.
- Il risultato resta nella registrazione (campo `an`: `k` impronta della taratura, `t` dati lungo il tempo, `o` misure) e si rifà se `k` cambia; se cambia il calcolo aumenta `VER`. Non viaggia nella copia di sicurezza. Massimo 10 minuti (`AU.max`). `trkOf(r)` dà i dati lungo il tempo da mostrare.

## Rapporto approfondito
- Richiesta di Aldo (1 gen 2027): un'analisi che non guarda la voce in tempo reale, ma passa con calma tutto un file con la sola voce e dà un rapporto finale dettagliato. Modulo `VoiceLoud.rt` subito prima dell'Analisi completa; vista `app` ("Rapporto") della scheda `#anp`, aperta da "Analisi approfondita" in Mi alleno (`#rfile`) o dalla tab di ogni analisi.
- `deep` parte dai dati dell'Analisi (`an.t`, `an.x`, `an.o`), così note, estensione e frasi coincidono col Riepilogo, e ripassa l'audio ogni 10 ms. Si calcola alla prima apertura e resta in `an.p`; se cambia il calcolo aumenta `PV`.
- HNR, jitter (ppq5) e shimmer (apq5) confrontati con Praat (parselmouth) sui 45 file di `esempi/`: correlazione 0,98-0,99. La soglia 12/18 dB (`LIM.hnr`) viene da quegli esempi. La voce soffiata non si distingue bene da quella pulita con queste misure: per questo il rapporto non lo dice.
- La fermezza si misura solo su note senza vibrato da 0,8 s in su, tolti i bordi: prima i professionisti degli esempi risultavano "poco fermi" (falso allarme). Le altre soglie sono scelte a mano.
- Un file scelto da qui non conta nei progressi nemmeno se `#imst` è spuntata: può essere la voce di un altro. Testi in terza persona ("la voce"), per lo stesso motivo.
- Ogni giudizio porta, se può, il punto da riascoltare. Mai diagnosi, mai dire che la persona si sforza.

## Studio di un brano
- Richiesta di Aldo (2 gen 2027): si carica la voce di una canzone e l'app segna i passaggi difficili per chi canta, con esercizi mirati e la tonalità più adatta. Modulo `VoiceLoud.br` subito prima dell'Analisi completa; vista `bra` («Brano») di `#anp`, aperta da Mi alleno (`#rfile`, `rvw`), dalla scheda dell'allievo (`#sbfile`) o dalla tab di ogni analisi. Il file non conta nei progressi: canta un altro.
- Non analizza l'audio: usa `an.t` e `an.o` e il Voice test di chi canta adesso (`vp`). Senza Voice test lo chiede e non propone nulla.
- `tonalita` prova da -18 a +18 semitoni con `costo`; un'ottava costa come circa otto semitoni di base. `parti` divide lo spostamento in ottava e base. Pesi (`peso`, punti in `passaggi`) scelti a mano guardando 12 esempi e due voci inventate, mai verificati da un insegnante.
- Un salto oltre l'ottava non si segna: negli esempi era quasi sempre una nota letta male.
- Gli esercizi sono i vocalizzi del Piano (`VO`, `fit`), «Canta le note» è `EXS.brano`, creato al momento: non deve comparire nei compiti. Mai note fuori dalla zona usabile. `#xbr` riporta allo studio e sparisce in `quit`.
- La tonalità provata resta nella registrazione (`ton`); quella consigliata non si salva, così segue un nuovo Voice test.

## Profilo psicologico della voce
- Richiesta di Aldo (1 gen 2027): un profilo psicologico del cantante e di ciò che esprime in quella registrazione. Parte del Rapporto (`#rtpsi`, dentro `VoiceLoud.rt`: `pezzi`, `tinta`, `soft`, `animo`, `ritratto`, `profilo`). È una lettura interpretativa: mai diagnosi, mai parole sulla salute o sullo stato d'animo di chi canta. L'app serve anche agli allievi.
- «Cosa esprime» è misurato: pesi `TW` calcolati su 506 frasi cantate di RAVDESS (23 attori, CC BY-NC-SA 4.0; l'audio non è nel repository; se l'app diventasse a pagamento vanno tolti). Su attori mai visti: 42% al primo colpo su cinque tinte (caso 20%), 71% tra le prime due, 80% raccolta/accesa. Se cambiano `tinta`, `pezzi` o una misura di `deep`, i pesi vanno ricalcolati e `PV` aumentato. Note e volume assoluto sono esclusi di proposito: dipendono da melodia, tipo di voce e microfono.
- «Che persona fa immaginare» non è provato da studi: limiti e testi scelti a mano guardando i 45 esempi. Parla sempre di ciò che può immaginare chi ascolta. Le percentuali scritte nella pagina sono quelle della prova: se cambiano i pesi, cambiano anche lì.

## Prima e dopo
- Richiesta di Aldo (2 gen 2027, punto 3 di cinque idee approvate): due registrazioni dello stesso brano a distanza di tempo, con ciò che è migliorato e ciò che è peggiorato. Pannello `#pdp`, modulo subito dopo l'Analisi completa (`VoiceLoud.pd`). Si apre con `pdHook.open(id)` da Mi alleno, dalla scheda dell'allievo e dal Rapporto (`#rtpd`, la registrazione diventa il Dopo). Non è il segno Prima/Dopo della lezione (`lCmp`), che confronta due frasi segnate dal vivo.
- Usa gli stessi numeri di Analisi e Rapporto attraverso `VoiceLoud.an.full`, che li calcola e li salva senza aprire la scheda. Del confronto non si salva nulla.
- `allinea` cerca la stessa melodia (allineamento locale, 25 tonalità, velocità da metà al doppio). Se una parte sta fuori dal tratto in comune, si rianalizza solo quel tratto. Sulle coppie di esempi con melodie diverse il punteggio arriva a 0,66; sopra 0,7 è lo stesso brano, sotto l'app lo dice e si può forzare.
- Giudizi (`giudica`): solo intonazione, fermezza, fiato e vibrato, e solo se superano soglia ed errore statistico. I 45 esempi rianalizzati con un suono da telefono simulato non danno nessun giudizio falso: se cambiano `SG` o una misura di `deep`, va rifatta la prova. Pulizia e squillo cambiano anche di oltre 5 dB solo per il telefono, quindi restano in «né meglio né peggio».
- Lo spostamento di tutta la registrazione si toglie sempre da tutte e due, perché la soglia di 12 cents dell'Analisi faceva sembrare diversa la stessa registrazione. Una nota diversa nello stesso punto non si abbina: non si sa quale è giusta.
- Mai provato su due registrazioni vere della stessa persona a distanza di tempo.

## Confronto con un riferimento
- Tab `conf`, modulo in fondo a `index.html` (`VoiceLoud.cf`). `ana` passa i due audio, allo stesso volume, nella stessa `frame()` del microfono fuori tempo reale, scambiando a blocchi lo stato dal vivo: ogni nuova variabile globale usata da `frame()` va aggiunta a `swap`. `compare` allinea le melodie (DTW).
- Il tratto dura al massimo `MAX` = 60 s (richiesta di Aldo, 1 gen 2027; prima 20), la versione cantata il doppio. La frase proposta da sola resta entro `FR` = 20 s. `sveglia` tiene acceso lo schermo durante ascolto e calcolo.
- La versione cantata resta in memoria. I riferimenti salvati stanno nell'archivio `recs` con il campo `ref` (nome): `allRecs()` li esclude, `rawRecs()` no.
- Esempi pronti: file in `esempi/` e crediti in `esempi/esempi.json` (file, titolo, voce, tecnica, cantante, da/a = note MIDI, autore, licenza, licenzaUrl, fonte, nota). Il repository è pubblico: solo audio con licenza che permette di ridistribuirlo. Si scaricano solo quando servono. Gli esempi `grunge-*` e `rock-*` sono CC BY-NC-SA 4.0: se l'app diventasse a pagamento vanno tolti. Non togliere le note: contengono crediti, modifiche e avvisi.
- L'app è per uomini e donne con estensioni diverse (Aldo, 29 dic 2026): niente testi o soglie nuovi pensati solo per il baritono.

## Movimenti da manuale
- Richiesta di Aldo del 31 dic 2026: vedere i movimenti anatomici dei sample «in maniera certa, da manuale». Pannello `#mnp` nel Confronto (`mnb`, dentro il modulo del Confronto; `VoiceLoud.cf.MAN/FON/LIV` per i test).
- `MAN` ha una scheda per ogni `tecnica` dichiarata in `esempi.json`; un nuovo esempio con una tecnica nuova vuole la sua scheda. Ogni passo ha fonti (`FON`) e livello di accordo (`LIV`). Mai aggiungere un movimento, un muscolo o una fonte senza averla letta; dove le fonti tacciono si usa `nil` e la struttura resta in `unk` (tratteggiata).
- Mai scrivere che il disegno mostra cosa ha fatto quel cantante. Grunge, rock e i file scelti da chi usa l'app non hanno tecnica dichiarata: `mnEst` dà una stima, chiamata stima.
- `VoceVista.manual({pose,mus,unk,vib,from})` in `anatomia.html` accende solo i muscoli passati; `set` e `rest` tornano al modello stimato.
- Riprese reali (scelta di Aldo del 31 dic 2026: «Sì, video e link»): in fondo a `#mnp`, `ripHtml`. File e anteprime `.jpg` in `riprese/`, crediti in `RIP`, abbinamento alle tecniche in `RIPT`. Solo file con licenza che permette di ripubblicarli; indicare sempre autori e modifiche. I video del Complete Vocal Institute (`RIPL`) sono protetti: solo link. Si scaricano solo quando si preme play. Mai scrivere che mostrano il cantante del sample, né chiamare belting le emissioni Estill.

## Voice test
- Vista `test` in tutte e due le porte (`VTS` = prove, `vtr` = prova in corso, `VoiceLoud.vt` per i test). Profilo: `vl-voce` per il proprietario, campo `vt` dell'allievo in `vl-allievi`; `vp()` dà quello di chi canta adesso. Le prove sono salvate una per una.
- Tutto ciò che dipende dall'estensione passa da qui: `vRange` (zona usabile), `vStart` (partenza degli esercizi), `vShift` (note del riscaldamento), `vNote` (note alte del Percorso), `baseV` (laringe), `xTop` (limite degli esercizi). Senza profilo valgono i valori di partenza. Non aggiungere note fisse altrove.
- `vtBreak` cerca uno stacco quasi istantaneo: uno scivolo veloce non lo è (difetto trovato su voci vere, 7 su 7 ne avevano uno falso). In `vType` lo stacco conta solo con sesso maschile.
- `VTY` (valori attesi per tipo di voce) è una stima scelta a mano da estensioni di repertorio e passaggi di Miller, mai verificata su voci classificate. La voce parlata non entra nel tipo di proposito.

## Piano di lavoro
- Richiesta di Aldo (1 gen 2027): dopo il Voice test di un nuovo allievo, dire se la voce è forte, leggera o bilanciata e creare un piano a settimane con stato attuale, percorso, respirazione, vocalizzi e risultato. Vista `piano` in tutte e due le porte, modulo in fondo a `index.html` (`VoiceLoud.pn`). Il resto dell'app lo chiama solo con `pnHook.draw`; il piano avvia i respiri con `rsHook.start`.
- `vPeso` (vicino a `vtTrait`) dà il tipo: segnali pesati tra -1 (leggera) e +1 (forte). Le soglie del timbro vengono da 20 cantanti di VocalSet spostati su come suona un telefono (coppie studio/telefono di SingBAP); misure e prova in `tests/data/forte-leggera.json`. Provate il 1 gen 2027 su 7 cantanti inesperti veri (SingBAP, CC BY 4.0; l'audio non è nel repository): quasi tutti risultano leggeri, forse perché cantano piano (non verificabile dal dataset). Il volume pesa molto (stessi 20 cantanti: 9 leggeri cantando piano, 0 cantando forte), perciò la candela chiede voce piena. Il microfono di un computer scurisce il suono di altri 5-10 dB: il giudizio vale per il telefono. Gli altri segnali sono pratica didattica, mai verificati su allievi. L'insegnante può scegliere il tipo a orecchio (`#pnt`) e la sua scelta vince.
- Si salvano solo i dati da cui nasce il piano (`vl-piano` per il proprietario, campo `pn` dell'allievo) e il registro delle sessioni; `build` ricostruisce settimane e testi. Cambiare `build`, `VO` o `VT` cambia quindi anche i piani già creati.
- Ogni vocalizzo passa da `fit`: mai note fuori dall'estensione misurata. Voce in crescita: niente salite, respiri al massimo medi.
- Le settimane avanzano con le sessioni fatte, non col calendario. Due sessioni faticose di fila alleggeriscono la settimana (`ease`).
- I traguardi (`aims`) sono quantità prudenti scelte a mano, non promesse. Le fonti in `SRC` sono state lette (Zhang 2016 e Hijleh e Pinto nel testo, le altre nel riassunto); sillabe e durata delle fasi sono pratica comune, e la pagina lo dice.
- Link `#piano=`: numeri e obiettivo, mai il nome. `clean` accetta solo campi e limiti di `SP`. Chi lo riceve deve accettarlo (`vl-pianoin`); il Voice test del piano si usa solo se non ne ha già uno. Le sessioni segnate dall'allievo arrivano all'insegnante solo con il suo consenso (vedi «Progressi condivisi»).
- Una vista nuova va aggiunta anche alla riga CSS che elenca `main[data-tab=...]>section`, altrimenti resta nascosta.

## Mappa della voce
- Richiesta di Aldo (2 gen 2027): nota per volume, con dove la voce è comoda, dove fatica e come si allarga nei mesi. Vista `mappa` in tutte e due le porte, modulo prima di Respiro (`VoiceLoud.mp`). Il resto dell'app lo chiama solo con `mpHook` (`tick`, `flush`, `draw`, `mute`).
- Dati: `vl-mappa` per il proprietario, campo `mp` dell'allievo; un archivio per mese con secondi per quadretto (semitono per 3 dB), oscillazione della nota e giudizio di chi canta, che vince sulla stima. Soglie in `CM`, scelte a mano.
- Solo microfono dal vivo: `mpHook.mute` esclude le note suonate dall'app, i file importati restano fuori perché il volume non si confronta. `passato` ricava una volta sola i mesi prima dalle registrazioni fatte qui.
- Il volume è in dBFS: telefono e distanza lo spostano. Mai scrivere che sono dB reali.
- La voce distorta non allarga la mappa (la nota dal vivo salta sulle sotto-armoniche).
- Segnali di fatica: spinta (`S.press`, `S.strain`) e nota che balla almeno il doppio del solito di chi canta, su due tenute o più. Sui 45 esempi di `esempi/`, con gli esempi dello stesso cantante uniti, nessun falso allarme, ma i professionisti non faticano e quasi nessuno ha abbastanza note per il confronto: mai verificati su una voce che fatica davvero. La spinta scatta di rado, anche nel belting.

## Scala degli acuti
- Richiesta di Aldo (2 gen 2027): gli acuti distorti gli riuscivano una sera e di solito no. Vista `acuti` in tutte e due le porte, modulo prima di Respiro (`VoiceLoud.ac`). Il resto dell'app lo chiama solo con `acHook` (`tick`, `draw`, `halt`).
- Ogni nota in tre passi: leggera (`L`), piena (`P`), graffiata (`G`). Limiti dal Voice test di chi canta (`limiti`): mai note fisse. Voce in crescita: niente oltre ciò che tiene già e niente graffio.
- `vl-acuti` per il proprietario, campo `ac` dell'allievo: solo il registro delle prove; `stato` ricava tutto da lì. Un gradino vale tre giorni facili; il graffio si apre dopo sei giorni di voce piena, con due semitoni di margine, mai due giorni di fila. Soglie in `CA`, scelte a mano, mai verificate da un insegnante.
- Dolore, voce roca e alcol chiudono la giornata (`st`), ma il motivo non si salva mai: è un dato sulla salute.
- Con la voce distorta la nota dal vivo non basta: sul video di Aldo (Do5 e La4, non nel repository) era giusta nel 9% e 0% degli istanti. `pettine` cerca le armoniche della nota chiesta: 100% e circa 80%, e 88-100% sulle quattro note distorte di `esempi/`; sulle due note pulite provate nessuna nota sbagliata accettata. Con l'urlo di un esempio accetta anche l'ottava sotto.
- L'app non distingue con certezza voce piena e falsetto: lo chiede. I segnali di spinta in gola non bocciano il graffio, perché scattano anche quando la nota dal vivo salta.

## Respiro
- Vista `resp` in tutte e due le porte, modulo in fondo a `index.html` (`RSX` = esercizi, `VoiceLoud.rs` per i test). Guidati (`plan`, fasi in secondi, senza microfono) e prove col microfono (`mis`). Il resto dell'app lo chiama solo con `rsHook.halt` (da `haltOwn` e `setTab`) e `rsHook.draw`.
- Progressi: `vl-resp` per il proprietario, campo `rs` dell'allievo in `vl-allievi`. Opzioni: `vl-ropt`.
- Il disegno segue il conto, non misura il corpo: non scrivere che l'app "vede" il diaframma. Le soglie di costanza del soffio sono scelte a mano, mai verificate su una persona. Il rapporto S/Z è un'indicazione, non una diagnosi. Nessuna sospensione oltre 7 secondi.

## Diario della voce
- Richiesta di Aldo (2 gen 2027): poche domande al giorno su stanchezza, raucedine e sonno, accanto al lavoro svolto. Vista `diario`, solo in Mi alleno (`tabHas` la esclude da Insegno), modulo prima del Piano in `index.html` (`VoiceLoud.di`). Il resto dell'app lo chiama solo con `diHook.draw`.
- Sono dati sulla salute: stanno solo in `vl-diario` nel browser di chi li scrive. Mai in Firestore, nei link, nella scheda dell'allievo o tra i progressi che arrivano all'insegnante. Escono solo nella copia di sicurezza, che la persona salva da sé; la pagina lo dice.
- Il lavoro viene da `days` (solo microfono dal vivo), mai da `dayAll`: un file importato ha la data dell'importazione, non del canto.
- Il confronto "giorno dopo la distorsione" (`after`) usa solo risposte date prima di cantare (`p` assente) e compare con almeno 4 giorni per gruppo: è ciò che la persona ha annotato, mai una causa. Le soglie in `DC` sono scelte a mano, tranne le tre settimane di voce roca, prese dalla pagina NIDCD (letta). Mai diagnosi.

## Login Google (Firebase)
- `window.VL_AUTH` in testa a `index.html`: `cfg` è la configurazione web del progetto Firebase di Aldo (null = nessun login), `allow` contiene solo l'uid di Aldo, amministratore principale (lo stesso uid sta in `firestore.rules`). Mai scrivere nel repository l'email di Aldo né valori ricavati da essa: il repository è pubblico.
- Senza accesso già fatto (`localStorage['vl-auth']`) la classe `vl-lock` su `<html>` nasconde tutto tranne `#gate`. Dopo il primo accesso l'app si apre subito, anche senza rete; online Firebase conferma o richiude. Esci è nello Storico (`#accsec`).
- È una protezione dell'uso, non dei file: il codice resta pubblico. I dati di Aldo stanno solo nel suo browser.
- Nei test: `__vlFbCfg` e `__vlFirebase` (Firebase finto) prima del caricamento della pagina. Harness jsdom e `page()` in Chrome mettono `__vlFbCfg=null`, cioè login spento, salvo nei test del login.
- Progetto Firebase `voice-loud` (la chiave web non è un segreto). Google come metodo di accesso e `aldocolciago-sys.github.io` tra i domini autorizzati li configura Aldo nella console.

## Ruoli e utenti (Firestore)
- Ruoli: `admin` (tutto più la sezione Utenti `#utp`), `insegnante` (tutto tranne Utenti), `studente` (niente porta Insegno). `attesa` = ha fatto l'accesso ma non entra. Aldo è l'unico admin per ora; un admin può anche insegnare.
- Scheda `utenti/{uid}` = `{nome,email,ruolo,ins,insNome,creato}`. La crea l'utente al primo accesso, sempre in attesa; ruolo e insegnante li cambia solo un admin. Nel database ci sono solo questi dati e i progressi condivisi: allievi, lezioni e registrazioni restano nel browser.
- I permessi veri sono in `firestore.rules`, non nella pagina. Il push non le pubblica: dopo ogni modifica Aldo deve incollarle nella console Firebase. Test nell'emulatore: `npm run test:rules` (Java 25), anche su GitHub Actions.
- `data-ruolo` su `<html>` (assente col login spento = tutto tranne Utenti). Classi `solo-admin` e `solo-ins` per nascondere; `areaOk` decide le porte. Il ruolo è copiato in `vl-ruolo` per aprire senza rete. L'admin principale entra anche se il database non risponde.
- Requisito di Aldo (29 dic 2026): uno studente non deve mai vedere né raggiungere Insegno. `fuori()` lo riporta alla schermata iniziale; il ruolo si ricontrolla quando l'app torna in primo piano.
- Uno studente assegnato compare in Insegno (`#stl`); la scheda locale creata da lì ha il campo `uid`.
- Nei test il Firebase finto (`fakeFb`) deve avere anche `getFirestore`, altrimenti il login si ferma.

## Progressi condivisi con l'insegnante
- Richiesta di Aldo (2 gen 2027): ciò che l'allievo segna a casa compare nella sua scheda in Insegno (`#sprg`), con il riepilogo della settimana. Serve il consenso dello studente (`#shp`, in fondo a Mi alleno), che vale per un solo insegnante: se cambia, si cancella tutto e si chiede di nuovo.
- Cosa parte lo decide `VoiceLoud.pr.own()`: una riga per giorno, 8 settimane, con sessioni del piano, secondi di respiro, S più lunga, esercizi e punteggio. Mai registrazioni, Voice test, note, obiettivi scritti, diario o dati sulla salute. Aggiungere un campo vuol dire cambiare anche il testo del consenso (`#shn`) e chiederlo di nuovo. Ciò che arriva passa da `clean`.
- Documento `progressi/{uid}` = `{ins,dev,agg,dati}`; consenso in `vl-cond` (browser dello studente). Invia un solo dispositivo (`dev`). Se il documento non c'è più non si ricrea da solo: qualcuno lo ha tolto. Invii e cancellazioni stanno in coda (`coda`), altrimenti un invio in corso ricreerebbe i dati cancellati.
- Chi aggiunge un esercizio o una prova che conta per l'allievo chiama `fatto()` dopo aver salvato. Nella scheda dell'insegnante i dati stanno solo in memoria.
- Le regole nuove vanno pubblicate da Aldo nella console; finché non lo fa, il consenso risponde che il database non accetta i dati e il resto dell'app funziona come prima.

## Vista anatomica
- `anatomia.html` è l'originale (copia in `/mnt/project-files/vista-anatomica/index.html`); l'app la carica come `anatomia.html#embed` e la pilota con `VoceVista.set` / `rest` / `manual`. Rifatta il 1 gen 2027 su richiesta di Aldo («più stabile, preciso e veritiero», corde vere e false comprese).
- Forma di bocca e gola: F1 e F2, riportati a 17 cm con `tratto()` (mai `baseV`), danno con `ART.inv` una forma che suona così. Modi e tabella vengono dalle aree in risonanza di Story 2008 (`tests/data/tratto-vocale.js`, che li rigenera); i test ricalcolano le formanti della forma disegnata. Confronto con la risonanza di una persona che canta (`riprese/canto-1.mp4`, 152 istanti): correlazione 0,4-0,5 con apertura di labbra, bocca e gola, come la regola di prima: conta come verso, non come misura.
- Stabilità: mediana di 0,35 s, tempi di risposta per ogni parte (`SLOW`), pause sotto 0,3 s ignorate, forma ferma sopra 350 Hz. Sui 24 audio di prova i salti di oltre il 25% dell'apertura sono scesi da 183 a 43.
- Laringe e palato molle (richiesta di Aldo, 2 gen 2027: «più coerente e reale»): dal suono non si sentono (`S.vtl` segue la vocale, non la laringe: 0,39 e 0,03 su due risonanze), perciò il disegno usa la posizione tipica per nota e vocale. Tutto sta in `POST` (`anatomia.html`), con misure e prove in `tests/data/laringe-palato.js`: 0,83 mm a semitono (12 cantanti, 33 scale su 36 salgono; su un cantante mai visto l'errore tipico scende da 2,6 a 1,5 mm), vocali da 13 cantanti (la «u» 4 mm sotto la «i»), inclinazione di 5° in mezza ottava, palato più alto nella «u» che nella «a». Mai scrivere che è una misura di chi canta.
- Il punto di partenza è la voce parlata (`stParla`): Voice test, altrimenti un quarto dell'estensione. Negli esempi del Confronto vale una nota bassa del tratto.
- L'inclinazione è l'angolo tra tiroide e cricoide: nel disegno ne ruotano metà ciascuna. Le corde si allungano di conseguenza e il test le confronta con la TAC di 49 cantanti (+14%, +8%). A nota uguale la vocale non inclina la laringe (misurato sulle stesse risonanze, ±1,5°). Non provata su un video: i due disponibili non bastano.
- Lasciati fuori di proposito: il volume (i lirici abbassano la laringe cantando forte, nel belting è alta) e il palato che si abbassa in «m», «n» e a bocca chiusa (provato su 84 frasi italiane di GTSinger: ne trova meno di metà e sbaglia su «u» e «l»).
- Palato molle: aperto a riposo, chiuso cantando; dopo il Test vale quello misurato, per la voce che lo ha fatto (`palOk`). Nel manuale ciò che non si sa resta tratteggiato (`unk`).
- `corpo(S)` in `index.html` è l'unica stima di chiusura, fessura, TA e CT per disegni e testi (Anatomia, vista semplice, Analisi): non usare `S.cq`, `S.ta`, `S.ct`, che restano solo per altre regole. Pesi scelti a mano su 23 esempi: belting sempre più chiuso delle voci soffiate (prima una soffiata risultava chiusa al 100%). Mai verificata su misure delle corde.
- Disegno: testa ricalcata da `riprese/palato-scala.mp4`, corde di fronte da `riprese/stroboscopia.mp4` (CC BY 4.0, crediti in «Da dove viene il disegno»). Distorsione regolare o irregolare (`reg`): due famiglie descritte da uno studio su 6 cantanti; mai dire quale struttura vibra.

## Gola in realtà aumentata
- Scelta di Aldo (2 gen 2027) tra quattro idee «innovative e futuristiche»: inquadrarsi e vedere laringe, corde e palato sul proprio collo. Prototipo: la fluidità va provata sul suo telefono (la pagina scrive le immagini al secondo). Mai provata su Safari, né su un video vero di una persona che gira la testa.
- `gola.html` tiene fotocamera, riconoscimento del viso e disegno 3D (WebGL, nessuna libreria grafica); `index.html` la apre in `#golap` (`golaOpen`, `golaClose`, da Mi alleno `data-act=gola` e da Anatomia `#vG`) e le passa solo i numeri di `anatPose`. Il microfono resta quello dell'app. `quit` la chiude.
- Le immagini non si salvano e non escono dal telefono: lo impone la Content-Security-Policy della pagina. Per questo MediaPipe è fermo alla 0.10.21, copiata in `vendor/`: le versioni nuove mandano statistiche a Google e non si possono spegnere. Un test lo controlla.
- `POST` è copiato identico da `anatomia.html` (test). Le forme usano le stesse coordinate, messe sul viso medio di MediaPipe: mento e distanza naso-mento danno posto e scala. Dal video si vede solo la testa: dove sta la laringe è una stima, e per questo si corregge toccando il pomo d'Adamo (`vl-gola` per il proprietario, `GFIX` in memoria per gli allievi). Il collo segue metà della rotazione della testa (`NECK`, scelto a mano).
- Inquadratura (Aldo dal telefono, 2 gen 2027: «sembra tutto zoommato»): si apre sempre con l'immagine intera della fotocamera (`posto`, zoom 1), anche se restano bordi neri; mai ritagli o ingrandimenti automatici. Si ingrandisce solo con −/+, due dita o «Collo». Alla fotocamera si chiedono lo zoom minimo e nessun ritaglio (`resizeMode`).
- Angolo e grandezza della tiroide per sesso da una TAC di 180 adulti (J Voice 2023, letto solo il riassunto). Mai scrivere che mostra la gola vera di chi canta.
- Prove (2 gen 2027, foto con movimento e rumore aggiunti): scarto dal mento 0,2% dell'altezza dell'immagine in movimento, tremolio 0,04% a testa ferma. `tests/media/volto.jpg` è una foto NASA di Eileen Collins, pubblico dominio.

## Utente
Aldo, baritono, interessato alla voce distorta grunge. Usa l'app dal telefono. Scrive in italiano. Notazione predefinita italiana con La3 = 440 Hz. Aldo ha scelto le lettere (A4 = 440 Hz): nei testi mai nomi di note fissi, sempre `nname`, `{72}` con `noteIn` o `data-nota`.
