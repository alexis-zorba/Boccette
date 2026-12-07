'use strict';

const techniqueLessons = {
    probe: {
        purpose: 'Verifica quanto restituiscono le sponde prima di usare i conteggi.',
        steps: ['Sulla corta di partenza conta da 40 verso 0. Il primo mezzo riferimento è 30, lo zero A.',
            'Metti il centro della bianca sul 30. Mira al segno verde B sulla lunga opposta al lato dei numeri. B è il punto della prima battuta.',
            'Usa la forza campione del 60%. Segui le tre battute sulle altre sponde e leggi dove la bianca ritocca la corta di partenza.'],
        worked: 'Parti da 30 e misura il ritorno. Ripeti la prova se cambi forza, mira o profilo.'
    },
    rail: {
        purpose: 'Scegli da dove partire per arrivare a un numero sul bordo del tavolo.',
        steps: ['Trova il bersaglio. La corta arriva a 40 all’angolo, poi sulla lunga leggi 50, 60, 70 e 80 in mezzeria.',
            'Dividi il numero di arrivo per due. Cerca il risultato sulla corta di partenza e allinea lì il centro della bianca.',
            'Dalla posizione trovata mira allo zero B. Il bersaglio è il punto di arrivo dopo le sponde.'],
        worked: 'Per l’arrivo 60 calcoli 60 ÷ 2 = 30. Parti dal 30 e mira a B. Il conteggio dà il riferimento nominale; dopo il tiro il tavolo misura lo scarto effettivo.'
    },
    low: {
        purpose: 'Prosegui lo striscio fino al ritorno sulla corta dalla quale hai lanciato.',
        steps: ['Memorizza le tre coppie del disegno. La riga in alto indica dove vuoi tornare, quella in basso dove mettere il centro della bianca.',
            'Per il 25 cerca a occhio la metà fra le partenze del 20 e del 30. Per il 35 usa la metà fra quelle del 30 e del 40.',
            'Come stima rapida, parti dal riferimento trovato per il ritorno 30. Ogni tre punti di arrivo spostati di circa due alla partenza nel verso opposto. Verifica la stima con il tiro.',
            'Mira a B con forza 60%. Leggi la battuta sulla corta e confrontala con il bersaglio.'],
        worked: 'Il disegno segue la traiettoria calcolata con il profilo attivo.'
    },
    fly: {
        purpose: 'Trasforma un bersaglio interno al panno in una lettura sulla corta.',
        steps: ['Trova il 5 sulla corta opposta alla tua, a metà fra 0 e 10. Traccia con lo sguardo la retta dal 5 attraverso il centro del boccino.',
            'Prolunga la retta fino alla corta di partenza. Leggi il numero in cui esce e dividilo per due.',
            'Sposta la bianca sul risultato e mira allo zero B. La retta tratteggiata che passa per il boccino serve a leggere il numero.'],
        worked: 'Nell’esempio la retta dal 5 esce a 28. Calcoli 28 ÷ 2 = 14. La linea di tiro parte dal 14 e va a B.'
    },
    middle: {
        purpose: 'Leggi la partenza quando il boccino si trova sulla linea di mezzeria.',
        steps: ['Controlla che il centro del boccino sia a metà della lunghezza del tavolo.',
            'Dal boccino traccia una parallela alle sponde lunghe fino alla tua corta. Conserva la stessa distanza dalla lunga per tutta la proiezione.',
            'Leggi la coordinata sulla corta e parti da quel numero. Mira a B e verifica il passaggio della bianca alla mezzeria.'],
        worked: 'La proiezione arriva al 27. In questo esercizio il numero si riporta direttamente: partenza 27.'
    },
    straight: {
        purpose: 'Fai fermare la bianca accanto al pallino con un tiro diretto.',
        steps: ['Individua la linea libera fra partenza e pallino. Controlla che ci passi tutta la boccia, anche vicino al castello.',
            'Scegli un punto di arresto dalla tua parte del pallino. Se vuoi sfiorarlo, sposta la mira di circa un raggio rispetto al suo centro.',
            'Mantieni direzione e partenza e varia solo la forza. Il bersaglio dell’esercizio è entro 10 cm tra i centri, senza sponde.'],
        worked: 'Il tiro di esempio arriva vicino al pallino con meno di un quinto della forza disponibile.'
    },
    bank: {
        purpose: 'Usa una lunga per aggirare le rosse e arrivare al boccino.',
        steps: ['Scegli la lunga e immagina il pallino riflesso oltre il bordo. Unisci partenza e immagine. L’intersezione con la lunga è la prima stima della mira.',
            'Con rimbalzo ideale e distanze uguali dalla sponda, il punto cade a metà fra le due proiezioni. Qui la sponda frena la componente perpendicolare della velocità, quindi correggi la battuta verso la partenza.',
            'Conta i diamanti dal tuo angolo. In questo esempio la battuta simulata cade a circa 4,4 intervalli, appena oltre la mezzeria che vale 4.'],
        worked: 'La bianca tocca prima la lunga nel quadrato superiore e poi il pallino. Nel replay, scegli «Prima sponda» per confrontare la battuta con i diamanti.'
    },
    short: {
        purpose: 'Raggiungi il pallino da dietro passando dalla corta di fronte al giocatore.',
        steps: ['Proietta il pallino sulla corta opposta. Immagina un secondo pallino oltre quella corta alla stessa distanza.',
            'Traguarda il pallino immaginario da una partenza laterale. Controlla che all’andata la bianca passi accanto al pallino vero e lasci libero il castello.',
            'Leggi la battuta sulla corta da 0 a 40. Nel tiro illustrato cade vicino a 12. Dopo il rimbalzo la bianca torna verso di te.'],
        worked: 'La prima battuta è sulla corta opposta. Il contatto con il pallino avviene sul percorso di ritorno.'
    },
    double: {
        purpose: 'Costruisci due battute in ordine per aggirare un ostacolo.',
        steps: ['Parti dal boccino e decidi da dove vuoi raggiungerlo. Nel disegno la corta opposta è la seconda sponda.',
            'Rifletti idealmente il boccino oltre la seconda sponda. Rifletti questa immagine oltre la prima lunga. La retta dalla bianca all’ultima immagine indica la zona della prima battuta.',
            'Segui i segni 1 e 2 in ordine. La prima battuta dell’esempio è appena oltre il quarto intervallo della lunga. Usa il replay per correggere la stima ideale.'],
        worked: 'La bianca passa sulla lunga, sulla corta opposta e infine sul boccino. Entrambi i riferimenti servono a ripetere il tiro.'
    },
    pins: {
        purpose: 'Passa dalla corta opposta per colpire la rossa sul lato che la spinge verso il castello.',
        steps: ['Scegli il primo birillo. Nel disegno è il bianco più vicino alla rossa. Unisci i loro centri e prolunga la linea oltre la rossa, verso la corta opposta. Su quel prolungamento immagina una bianca appoggiata alla rossa. Il suo centro G si trova a un diametro dal centro della rossa.',
            'Trova la battuta. Immagina che la corta opposta sia uno specchio. Copia G dall’altra parte, alla stessa distanza dalla sponda e alla stessa altezza: ottieni G′. Guarda da P verso G′. Dove questa retta attraversa la corta trovi la prima stima del punto di mira.',
            'Parti da corta 27,5 e lunga 40. Mira sulla corta opposta tra 20 e 30, appena dal lato del 20 rispetto a metà intervallo. All’andata la bianca deve passare accanto alla rossa. Al ritorno il suo centro deve raggiungere G: è da quel lato che la rossa parte verso il birillo.'],
        worked: 'Per ripetere il tiro usa questi valori sul tavolo.'
    },
    approach: {
        purpose: 'Prendi il punto anche quando il pallino è già coperto da una rossa.',
        steps: ['Usa la distanza tra pallino e rossa più vicina come raggio di un cerchio immaginario. Per prendere il punto il centro della bianca deve fermarsi dentro.',
            'Scegli un ingresso libero nel cerchio. Per un accosto diretto mira di lato al pallino, così puoi fermare la bianca senza spostarlo.',
            'Riduci la forza se oltrepassi il cerchio. A parità di mira, confronta nel replay le distanze finali delle due bocce.'],
        worked: 'In questa disposizione il Rosso tiene il punto all’inizio. Il tiro illustrato ferma la bianca più vicino al pallino.'
    },
    contact: {
        purpose: 'Scegli una traiettoria che raggiunga il boccino come prima biglia.',
        steps: ['Guarda la linea diretta fra bianca e boccino. Se una boccia o il castello chiude il passaggio, cerca un accesso da un altro lato.',
            'Per contare le battute parti dal boccino e risali a ritroso fino alla bianca. In questo esempio hai due riferimenti, prima una lunga e poi la corta opposta.',
            'Mira al primo riferimento. Nel replay usa «Primo contatto» per vedere quale biglia hai raggiunto e «Rivedi il tiro» per verificarne l’accosto finale.'],
        worked: 'Il primo urto fra biglie è con il pallino blu. Il tiro di esempio lascia la bianca a punto.'
    }
};

function openTechniqueGuide(id, title, scene) {
    const lesson = techniqueLessons[id], dialog = document.getElementById('technique-dialog');
    const example = document.getElementById('guide-example');
    const formula = document.getElementById('nino-low-formula');
    formula.hidden = id !== 'low';
    formula.open = false;
    const comparison = document.getElementById('nino-comparison');
    comparison.hidden = id !== 'low';
    comparison.open = false;
    document.getElementById('nino-low-pairs').hidden = id !== 'low';
    document.getElementById('guide-title').textContent = title;
    document.getElementById('guide-purpose').textContent = lesson.purpose;
    document.getElementById('guide-steps').replaceChildren(...lesson.steps.map(step => Object.assign(document.createElement('li'), { textContent: step })));
    const worked = document.getElementById('guide-worked');
    worked.textContent = [lesson.worked, scene.reading].filter(Boolean).join(' ');
    if (id === 'low' || id === 'probe') {
        const fmt = n => n.toLocaleString('it-IT',{maximumFractionDigits:1});
        worked.textContent += ' Partenza ' + fmt(scene.sampleStart) + ' · ' + (scene.measuredReturn === null ?
            'il tiro si ferma prima del ritorno.' : 'ritorno misurato ' + fmt(scene.measuredReturn) + '.');
        if (scene.refs) {
            const body = comparison.querySelector('tbody');
            body.replaceChildren();
            for (const {start, classic, current} of scene.refs.comparison) {
                const row = body.insertRow();
                const delta = classic === null || current === null ? null : current - classic;
                for (const text of [fmt(start), classic === null ? '—' : fmt(classic),
                    current === null ? '—' : fmt(current), delta === null ? '—' : (Math.abs(delta) < 0.05 ? '0' : (delta > 0 ? '+' : '') + fmt(delta))]) {
                    row.insertCell().textContent = text;
                }
            }
            const goals = [20,30,40];
            const starts = goals.map(goal => scene.refs.nearest(goal)?.start);
            const figure = document.getElementById('nino-low-pairs');
            const groups = figure.querySelectorAll('svg > g');
            const lines = groups[1].querySelectorAll('path');
            const entries = [];
            const min = Math.min(20,...starts.filter(Number.isFinite));
            const position = value => 25 + 270*(value-min)/(40-min);
            for (const [i,goal] of goals.entries()) {
                const start = starts[i], has = Number.isFinite(start);
                const x = position(goal), dest = has ? position(start) : x;
                groups[2].querySelectorAll('text')[i].setAttribute('x',x);
                groups[2].querySelectorAll('circle')[i].setAttribute('cx',x);
                lines[i].setAttribute('d',has ? 'M'+x+' 47 L'+dest+' 99' : '');
                const label = groups[3].querySelectorAll('text')[2-i];
                label.setAttribute('x',dest);
                label.textContent = has ? fmt(start) : '—';
                groups[3].querySelectorAll('circle')[2-i].setAttribute('cx',dest);
                entries.push('Ritorno ' + goal + (has ? ', partenza ' + fmt(start) : ', fuori portata entro un punto'));
            }
            const list = entries.join('. ') + '.';
            figure.querySelector('svg').setAttribute('aria-label',list);
            document.getElementById('guide-steps').firstChild.textContent = list + ' Le partenze sono misurate a passi di mezzo punto.';
        }
    }
    if (scene.pinAim) {
        const a = scene.pinAim;
        worked.textContent += ' La proiezione di G sulla corta vale ' + a.ghostReading +
            '. Da P alla corta ci sono 8 intervalli di lunga, dalla corta a G circa 3. Sullo specchio ideale percorri 8 degli 11 intervalli totali prima della battuta. Il conto è 27,5 + (' +
            a.ghostReading + ' − 27,5) × 8/11 ≈ ' + a.idealReading + '. Nel replay «Prima sponda» misura ' + a.railReading +
            ': la sponda simulata frena il rimbalzo. Seleziona «Primo contatto» e controlla che la bianca sia sul lato della rossa rivolto alla corta opposta. La rossa abbatte due bianchi e il centrale, per ' + a.points + ' punti.';
    }
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '-48 -53 1240 655');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', title + '. ' + lesson.purpose + ' Partenza a destra.');
    function shape(tag, attrs, content) {
        const el = document.createElementNS(ns, tag);
        for (const [key, val] of Object.entries(attrs)) el.setAttribute(key, val);
        if (content) el.textContent = content;
        svg.append(el);
        return el;
    }
    const dot = (p, r, color) => shape('circle', { cx:p.x, cy:p.y, r, fill:color });
    const label = (p, text, color) => shape('text', { x:p.x, y:p.y, fill:color, 'text-anchor':'middle', 'font-size':36, 'font-weight':700 }, text);
    const line = (points, color, dash = '') => shape('polyline', { points:points.map(p => p.x+','+p.y).join(' '),
        fill:'none', stroke:color, 'stroke-width':5, 'stroke-dasharray':dash, 'stroke-linejoin':'round' });
    shape('rect', { x:0, y:0, width:1108, height:554, rx:6, fill:'#245b43', stroke:'#936c4c', 'stroke-width':16 });
    line([{x:554,y:0},{x:554,y:554}], '#75a68c', '8 9');
    for (let i=0; i<=8; i++) {
        const x=1096.4-i*135.6, color=i%2 ? '#acb6bd' : '#ebbf69';
        for (const y of [-8,562]) dot({x,y},5,color);
    }
    for (const [x,y] of [[554,277],[530,277],[578,277],[554,253],[554,301]]) dot({x,y},5,'#efd1a5');
    if (scene.zeroB) {
        for (const value of [0,10,20,30,40]) label({ x:1168, y:552-value*13.27 }, String(value), '#e5c984');
        if (id === 'rail') {
            for (const [i,value] of [40,50,60,70,80].entries()) label({x:1096-i*135.6,y:-20},String(value),'#e5c984');
        }
    }
    if (id === 'approach') {
        const red = scene.objects.find(ball => ball.team === 'red');
        shape('circle',{cx:scene.target.x,cy:scene.target.y,r:Math.hypot(red.x-scene.target.x,red.y-scene.target.y),
            fill:'none',stroke:'#9de3b4','stroke-width':4,'stroke-dasharray':'9 7'});
    }
    if (scene.pinAim) {
        const hit = scene.pinAim.ghost;
        shape('circle',{cx:hit.x,cy:hit.y,r:12,fill:'none',stroke:'#fff8df','stroke-width':3,'stroke-dasharray':'5 3'});
    }
    for (const ball of scene.objects ?? []) dot(ball,ball.team==='jack'?10:12,{ jack:'#4c95ff',red:'#f07d70',white:'#fff2d6' }[ball.team]);
    if (scene.construction?.length) line(scene.construction,'#ffb18e','11 10');
    line(scene.aiming,'#f3d170','12 9');
    const trace = line(scene.route,'#fff8df');
    const targetTrace = scene.targetPath ? line(scene.targetPath,'#ff927a') : null;
    dot(scene.start,12,'#fff8df');
    shape('circle',{cx:scene.target.x,cy:scene.target.y,r:17,fill:'none',stroke:'#ffa58b','stroke-width':5});
    label({x:scene.start.x-30,y:Math.max(39,scene.start.y-12)},'P','#fff8df');
    if (scene.zeroB) { dot(scene.zeroB,10,'#96edc1'); label({x:scene.zeroB.x,y:596},'B','#96edc1'); }
    for (const mark of scene.marks ?? []) label({x:Math.max(33,Math.min(1070,mark.x)),y:mark.y<60?52:Math.min(527,mark.y-12)},mark.label,'#fff4b7');
    document.getElementById('guide-caption').textContent = 'Partenza P a destra. Giallo tratteggiato = mira. Cerchio corallo = bersaglio.' +
        (scene.zeroB ? ' B = prima sponda sul riferimento verde.' : ' I numeri indicano l’ordine delle battute.');
    const diagram = document.getElementById('guide-diagram');
    diagram.replaceChildren(svg);
    if (scene.pinAim) {
        const {ghost, pin, radius} = scene.pinAim;
        const inset = document.createElementNS(ns, 'svg');
        inset.setAttribute('viewBox', [ghost.x-35, ghost.y-25, pin.x-ghost.x+65, pin.y-ghost.y+55].join(' '));
        inset.setAttribute('role','img');
        inset.setAttribute('aria-label','Ingrandimento del contatto: il centro G della bianca immaginaria, la rossa e il primo birillo sono allineati.');
        function ring(p, r, color, outline, dash) {
            const circle = shape('circle',{cx:p.x,cy:p.y,r,fill:color,stroke:outline,'stroke-width':1.2,'stroke-dasharray':dash});
            inset.append(circle);
        }
        ring(ghost,radius,'#28382f','#fff2d6','3 1');
        ring(scene.target,radius,'#e47868','#ea9b89','');
        ring(pin,2.7,'#fff2d6','#fff2d6','');
        const axis = line([ghost,pin],'#ffcf91','2 2');
        axis.setAttribute('stroke-width',1.2); inset.append(axis);
        for (const [pos, text] of [[ghost,'G'],[scene.target,'Rossa'],[pin,'Birillo']]) {
            ring(pos,1,'#fff2d6','#fff2d6','');
            const t = label({x:pos.x,y:pos.y+20},text,'#fff2d6');
            t.setAttribute('font-size',7); inset.append(t);
        }
        const note = document.createElement('p');
        note.textContent = 'Dove colpire la rossa · dettaglio ingrandito';
        diagram.append(note,inset);
    }
    if (['bank','short','double','pins'].includes(id)) {
        // Unfold the table in reverse order. The original source diagram above
        // uses the simulated rebounds; this construction assumes ideal cushions.
        const unfolded = document.createElementNS(ns, 'svg');
        unfolded.setAttribute('role','img');
        unfolded.setAttribute('aria-label','Costruzione ideale. La retta dalla partenza alle immagini riflesse indica la prima battuta.');
        const aimTarget = scene.pinAim?.ghost ?? scene.target;
        const image = { ...aimTarget };
        const copies = [];
        for (const hit of [...scene.marks].reverse()) {
            const axis = ['top','bottom'].includes(hit.rail) ? 'y' : 'x';
            const edge = {top:11.6,bottom:542.4,far:11.6,start:1096.4}[hit.rail];
            image[axis] = 2*edge-image[axis];
            copies.push({ ...image });
        }
        const xs = [0,1108,...copies.map(p=>p.x)], ys = [0,554,...copies.map(p=>p.y)];
        unfolded.setAttribute('viewBox',[Math.min(...xs)-70,Math.min(...ys)-68,
            Math.max(...xs)-Math.min(...xs)+150,Math.max(...ys)-Math.min(...ys)+140].join(' '));
        function put(tag, attrs, content) { const el=shape(tag,attrs,content); unfolded.append(el); }
        put('rect',{x:0,y:0,width:1108,height:554,fill:'#245b43',stroke:'#936c4c','stroke-width':12});
        put('polyline',{points:[aimTarget,...copies].map(p=>p.x+','+p.y).join(' '),fill:'none',stroke:'#ffb18e','stroke-width':5,'stroke-dasharray':'12 10'});
        put('line',{x1:scene.start.x,y1:scene.start.y,x2:image.x,y2:image.y,stroke:'#f3d170','stroke-width':6});
        for(const [i,p] of [aimTarget,...copies].entries()){
            put('circle',{cx:p.x,cy:p.y,r:16,fill:i?'#ffb18e':'#559aff'});
            put('text',{x:p.x+22,y:p.y-15,fill:'#fff8df','font-size':40},(scene.pinAim ? ['G','G′'] : ['T','T′','T″'])[i]);
        }
        put('circle',{cx:scene.start.x,cy:scene.start.y,r:15,fill:'#fff8df'});
        const note=document.createElement('p');
        note.textContent='Costruzione di mira con sponde ideali. T è il bersaglio, gli apici indicano le sue immagini. Segui la linea gialla dalla bianca fino al primo bordo.';
        if (scene.pinAim) note.textContent = 'Dove mirare sulla corta · segui la gialla dalla partenza a destra verso G′. Il bordo sinistro del tavolo verde indica la battuta ideale.';
        diagram.append(note,unfolded);
    }
    example.open = false;
    function reveal() {
        trace.style.display = example.open ? '' : 'none';
        if (targetTrace) targetTrace.style.display = example.open ? '' : 'none';
    }
    example.ontoggle = reveal;
    reveal();
    dialog.showModal();
    dialog.scrollTop = 0;
}
