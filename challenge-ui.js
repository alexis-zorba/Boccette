'use strict';

function createBoccetteChallenge(engine, portrait) {
    const $ = id => document.getElementById(id);
    const table = $('challenge-table');
    const ctx = table.getContext('2d');
    const controls = [$('match-position'), $('match-angle'), $('match-power'), $('match-long')];
    const [position, angle, power] = controls;
    const inputs = [...$('ai-settings').querySelectorAll('input[data-level]')];
    const choices = $('route-choices');
    const edit = $('board-editor');
    const states = new Map();
    const { width, height, radius, pins, other } = engine;
    const margin = 31;
    const palette = { white: '#fff3d4', red: '#ef796f', jack: getComputedStyle(table).getPropertyValue('--pallino').trim() };
    const storageKey = 'boccette-ai-ranges-v2';
    const format = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
    const errorFormat = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3, signDisplay: 'exceptZero' });
    const startInputs = [20, 0, 30, 40];
    const scenarios = [
        {
            id: 'straight', name: 'Fermati corto',
            description: 'Porta la bianca entro 10 cm dal boccino, senza toccare sponde o regalare birilli.',
            objects: [{ team: 'jack', x: 392, y: 363 }]
        },
        {
            id: 'bank', name: 'Specchio a una sponda',
            description: 'Passa di fianco alle rosse. Tocca prima una sponda lunga, poi il boccino, e lascia la bianca a punto.',
            objects: [{ team: 'jack', x: 360, y: 253 }, { team: 'red', x: 688, y: 253 }, { team: 'red', x: 694, y: 284 }]
        },
        {
            id: 'short', name: 'Ritorno di corta',
            description: 'Supera il boccino, tocca la sponda corta di fronte a te e raggiungilo al ritorno. Vince l’accosto più vicino.',
            objects: [{ team: 'jack', x: 360, y: 334 }, { team: 'red', x: 660, y: 305 }]
        },
        {
            id: 'double', name: 'Doppio specchio',
            description: 'Aggira il gruppo di boccette con due rimbalzi. Il primo contatto con una palla deve essere quello con il boccino.',
            objects: [{ team: 'jack', x: 383, y: 315 }, { team: 'red', x: 675, y: 293 }, { team: 'red', x: 702, y: 325 }, { team: 'white', x: 667, y: 355 }]
        },
        {
            id: 'pins', name: 'Linea del castello',
            description: 'Spingi la rossa sui birilli. I birilli abbattuti dalla bianca danno punti all’avversario.',
            objects: [{ team: 'jack', x: 429, y: 158 }, { team: 'red', x: 663, y: 277 }]
        },
        {
            id: 'custom', name: 'Leggi il tavolo',
            description: 'Metti il boccino dove vuoi e aggiungi boccette. Prima confronta il tiro diretto e le sponde, poi scegli se accostare o cercare il castello. Usa i diamanti per tenere a mente il punto di battuta.',
            objects: [{ team: 'jack', x: 400, y: 280 }]
        }
    ];
    const tutorials = {
        straight: ['Trova il pallino blu. Fai scorrere Partenza finché fra la bianca e il pallino c’è un corridoio libero.',
            'Tocca il panno appena davanti al boccino per orientare la bianca. Abbassa la forza per farla arrivare quasi ferma.',
            'Premi Tira e leggi la distanza tra i centri. Se ti fermi corto, aumenta un poco la forza. Suggerisci tiro gioca un esempio che puoi rivedere con il cursore.'],
        approach: ['Individua la rossa più vicina al boccino. Per prendere il punto devi fermare la tua bianca ancora più vicino.',
            'Scegli una partenza che lasci libero un lato del boccino. Mira a quel lato e riduci la forza. Se la strada è chiusa, prova una sponda.',
            'Confronta le due distanze finali. A panno libero il traguardo dell’esercizio è entro 10 cm dal boccino.'],
        contact: ['Segui con lo sguardo la linea dalla tua partenza al pallino blu. Le altre boccette e il castello devono restare fuori dal percorso.',
            'Tocca il boccino per mirare al centro. Regola la forza perché la bianca lo raggiunga appena e si fermi vicino.',
            'Dopo il tiro controlla sia il primo contatto sia chi ha la boccetta più vicina al boccino.'],
        bank: ['Scegli una delle due sponde lunghe. Immagina un boccino dietro la sponda, alla stessa distanza dal bordo del boccino vero.',
            'Guarda dalla partenza verso il boccino immaginario. La linea taglia la lunga vicino al diamante di mira. Per esempio, se partenza e boccino distano ugualmente dalla lunga e li separano 4½ intervalli lungo il bordo, conta 2 intervalli dal tuo angolo. Su questo tavolo la bianca copre i restanti 2½ dopo la battuta.',
            'Prova il tiro. La sponda rallenta la bianca. Con Suggerisci tiro osserva il pallino numerato 1 e leggi la battuta effettiva in intervalli fra diamanti.'],
        short: ['Guarda la sponda corta di fronte alla tua partenza. Immagina un secondo boccino oltre quel bordo, alla stessa profondità del primo.',
            'Sposta la partenza di lato finché la linea verso il boccino immaginario passa accanto a quello vero. Mira al punto in cui quella linea attraversa la corta.',
            'La bianca deve oltrepassare il boccino e toccarlo tornando verso di te. Dopo il tiro leggi il riferimento della corta sulla scala da 0 a 40.'],
        double: ['Scegli da quale lato vuoi arrivare al boccino. La sponda che lo precede sarà la seconda. Cerca una prima sponda raggiungibile senza urtare il gruppo.',
            'Immagina il boccino riflesso oltre la seconda sponda. Rifletti questa immagine oltre la prima. La linea dalla partenza all’ultima immagine indica dove mirare sulla prima sponda.',
            'Premi Suggerisci tiro per vedere un esempio giocato. Segui i segni 1 e 2 sul panno, poi riprova mirando al primo riferimento.'],
        pins: ['Individua il bersaglio cerchiato e scegli un birillo. Immagina la linea che unisce il centro del bersaglio a quel birillo.',
            'Prolunga la linea dietro il bersaglio. Immagina lì una bianca che lo sfiora. Mira al centro della bianca immaginaria per spingere il bersaglio lungo la linea.',
            'Premi Suggerisci tiro, poi Primo contatto. Guarda da che lato la bianca tocca il bersaglio. Porta il cursore fino in fondo e segui la sua traccia colorata fino ai birilli.']
    };
    let active = null;
    let visible = false;
    let pending = 0;
    let raf = 0;
    let search = null;
    let ranges = { ...engine.defaults };
    try {
        let saved = JSON.parse(localStorage.getItem(storageKey));
        if (!saved) {
            const previous = JSON.parse(localStorage.getItem('boccette-ai-ranges-v1'));
            const previousDefaults = { principiante: 5, amatore: 3, professionista: 1 };
            saved = Object.fromEntries(Object.entries(previous ?? {}).filter(([key, value]) => value !== previousDefaults[key]));
        }
        ranges = engine.normalizeRanges(saved);
    } catch {}

    function freshPractice(index) {
        return { mode: 'practice', index, objects: scenarios[index].objects.map(item => ({ ...item })),
            place: null, inputs: [...startInputs], note: '', outcome: null };
    }

    function startHand(state) {
        const jack = { team: 'jack', x: 320 + Math.random() * 155, y: 95 + Math.random() * (height - 190) };
        Object.assign(state, { objects: [jack], remaining: { white: 4, red: 4 }, team: state.round % 2 ? 'white' : 'red',
            inputs: [...startInputs], note: '', ended: false, outcome: null });
    }

    function freshMatch(mode) {
        const state = { mode, round: 1, goal: +$('match-goal').value, points: { white: 0, red: 0 } };
        startHand(state);
        return state;
    }

    function setActive(state) {
        cancelAim();
        search = null;
        active = state;
        states.set(state.mode, state);
        if (state.goal) $('match-goal').value = state.goal;
        refresh();
        scheduleOpponent();
    }

    function goal() {
        const id = scenarios[active.index].id;
        return id === 'custom' ? $('practice-goal').value : id;
    }

    function targetIndex() {
        if (goal() !== 'pins') return active.objects.findIndex(ball => ball.team === 'jack');
        return active.targetIndex ?? Math.max(0, active.objects.findIndex(ball => ball.team === 'red'));
    }

    function updateTutorial() {
        const custom = scenarios[active.index].id === 'custom';
        const select = $('pin-target');
        const steps = [...tutorials[goal()]];
        if (custom) steps[0] = 'Disponi boccino e boccette sul panno. ' + steps[0];
        const list = $('tutorial-steps');
        if (list.dataset.key !== steps[0]) {
            list.replaceChildren(...steps.map(step => Object.assign(document.createElement('li'), { textContent: step })));
            list.dataset.key = steps[0];
        }
        const choose = custom && goal() === 'pins';
        $('target-control').hidden = $('move-target').hidden = !choose;
        if (choose) {
            const key = active.objects.map(ball => ball.team).join('/');
            if (select.dataset.key !== key) {
                let reds = 0;
                select.replaceChildren(...active.objects.flatMap((ball, i) => ball.team === 'white' ? [] :
                    [new Option(ball.team === 'jack' ? 'Boccino' : 'Rossa ' + (++reds), i)]));
                select.dataset.key = key;
            }
            select.value = String(targetIndex());
        }
        select.disabled = $('practice-goal').disabled = $('move-target').disabled = !!active.animation;
        $('move-target').setAttribute('aria-pressed', active.place === 'target');
    }

    function name(team) {
        return team === 'white' ? 'Bianco' : active.mode === 'ai' ? 'AI' : 'Rosso';
    }

    const scenarioButtons = scenarios.map((scenario, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = scenario.name;
        button.addEventListener('click', () => {
            if (!active.animation) setActive(freshPractice(i));
        });
        choices.append(button);
        return button;
    });

    function layout() {
        const practice = active.mode === 'practice';
        const scenario = practice ? scenarios[active.index] : null;
        choices.hidden = !practice;
        edit.hidden = scenario?.id !== 'custom';
        $('practice-tutorial').hidden = !practice;
        if (practice) updateTutorial();
        $('route-help').hidden = !practice;
        $('repeat-route').hidden = !practice || !active.outcome;
        $('match-bar').hidden = practice;
        $('match-scores').hidden = practice;
        $('match-rules').hidden = practice;
        $('ai-settings').hidden = active.mode !== 'ai';
        $('level-control').hidden = active.mode !== 'ai';
        $('challenge-title').textContent = scenario?.name ?? (active.mode === 'ai' ? 'Sfida AI' : 'Sfida locale');
        $('challenge-description').textContent = scenario?.description ??
            'Scegli la partenza, tocca il panno per mirare e regola la forza. Vince chi raggiunge per primo il traguardo.';
        scenarioButtons.forEach((button, i) => button.setAttribute('aria-pressed', practice && i === active.index));
        edit.querySelectorAll('[data-place]').forEach(button => {
            button.setAttribute('aria-pressed', active.place === button.dataset.place);
            button.disabled = Boolean(active.animation);
        });
    }

    function readShot() {
        return {
            long: active.inputs[3],
            y: engine.departureY(active.inputs[0]),
            angle: Math.PI + active.inputs[1] * Math.PI / 180,
            power: active.inputs[2]
        };
    }

    function aiTurn() {
        return active.mode === 'ai' && active.team === 'red' && !active.ended;
    }

    function canPlay() {
        return !search && !active.animation && !active.ended && !aiTurn() && !active.place;
    }

    function refresh() {
        if (!visible || !active) return;
        const practice = active.mode === 'practice';
        const ai = aiTurn();
        const disabled = !canPlay();
        layout();
        controls.forEach((input, i) => {
            input.value = active.inputs[i];
            input.disabled = disabled;
        });
        $('match-position-value').value = format.format(active.inputs[0]);
        $('match-long-value').value = format.format(active.inputs[3]);
        $('match-angle-value').value = format.format(active.inputs[1]) + '°';
        $('match-power-value').value = format.format(active.inputs[2]) + '%';
        const validStart = engine.canLaunch(active.objects, readShot().y, active.inputs[3]);
        $('match-shoot').disabled = disabled || !validStart;
        $('route-help').disabled = disabled;
        $('repeat-route').disabled = !!active.animation;
        $('next-hand').hidden = practice || !active.ended || !!active.winner;
        $('new-match').disabled = Boolean(active.animation);
        $('clear-obstacles').disabled = Boolean(active.animation);
        if (!practice) {
            $('match-bar').classList.toggle('finished', Boolean(active.winner));
            $('score-goal').textContent = 'a ' + active.goal;
            $('score-white').textContent = active.points.white;
            $('score-red').textContent = active.points.red;
            $('opponent-label').textContent = name('red');
            $('stock-white').textContent = active.remaining.white + ' boccette';
            $('stock-red').textContent = active.remaining.red + ' boccette';
        }
        let label = portrait() ? 'Partenza in basso.' : 'Partenza a destra.';
        if (active.animation) label = practice ? 'Tiro in corso.' : name(active.animation.team) + ' tira.';
        else if (search) label = 'Cerco un tiro che realizzi l’obiettivo…';
        else if (active.place) label = active.place === 'target' ? 'Tocca la nuova posizione del bersaglio.' :
            active.place === 'jack' ? 'Tocca il panno per spostare il boccino.' : 'Tocca il panno per piazzare la boccetta.';
        else if (!practice && !active.ended) {
            label = 'Mano ' + active.round + ' · ' + (ai ? 'L’AI sta scegliendo il tiro.' : 'Tocca a ' + name(active.team) + '. ' + label);
        } else if (!practice) label = 'Mano ' + active.round + ' conclusa.';
        if (!disabled && !validStart) label += ' Partenza occupata. Sposta la boccia con uno dei due cursori.';
        const status = label + (active.note ? ' ' + active.note : '');
        if ($('challenge-status').textContent !== status) $('challenge-status').textContent = status;
        $('shot-reading').hidden = !practice || !active.outcome || !!active.animation;
        $('replay-control').hidden = $('shot-reading').hidden;
        if (!$('shot-reading').hidden) $('shot-reading').textContent = reading(active.outcome);
        draw(active.animation?.frame);
    }

    function boardPoint(x, y) {
        return portrait() ? [margin + height - y, margin + x] : [margin + x, margin + y];
    }

    function line(points, color, weight, dashed = false) {
        ctx.beginPath();
        for (const point of points) ctx.lineTo(...boardPoint(point.x, point.y));
        ctx.strokeStyle = color;
        ctx.lineWidth = weight;
        if (dashed) ctx.setLineDash([12, 10]);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    function circle(x, y, size, color, outlined = false) {
        ctx.beginPath();
        ctx.arc(...boardPoint(x, y), size, 0, Math.PI * 2);
        if (outlined) {
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.stroke();
        } else {
            ctx.fillStyle = color;
            ctx.fill();
        }
    }

    function diamond(x, y, intermediate) {
        ctx.save();
        ctx.translate(...boardPoint(x, y));
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = intermediate ? '#acb6bd' : '#ebbf69';
        ctx.fillRect(-5, -5, 10, 10);
        ctx.restore();
    }

    function draw(frame) {
        if (!visible || !active) return;
        const w = portrait() ? height : width;
        const h = portrait() ? width : height;
        if (table.width !== w + 2 * margin || table.height !== h + 2 * margin) {
            table.width = w + 2 * margin;
            table.height = h + 2 * margin;
        }
        table.classList.toggle('vertical', portrait());
        ctx.clearRect(0, 0, table.width, table.height);
        ctx.fillStyle = '#704832';
        ctx.fillRect(margin - 16, margin - 16, w + 32, h + 32);
        ctx.fillStyle = '#245b43';
        ctx.fillRect(margin, margin, w, h);
        line([{ x: width + 7, y: 0 }, { x: width + 7, y: height }], '#477a63', 15);
        for (let i = 0; i <= 8; i++) {
            const x = radius + (width - 2 * radius) * i / 8;
            diamond(x, -6, i % 2);
            diamond(x, height + 6, i % 2);
        }
        ctx.font = '700 19px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i <= 4; i++) {
            const y = engine.departureY(i * 10);
            diamond(-6, y, i % 2);
            diamond(width + 6, y, i % 2);
            ctx.fillStyle = i % 2 ? '#acb6bd' : '#ebbf69';
            ctx.fillText(i * 10, ...boardPoint(width + 21, y));
        }
        line([{ x: width / 2, y: 0 }, { x: width / 2, y: height }], '#74a18a', 1.5, true);
        for (let value = 40; value <= 80; value += 10) {
            const x = engine.departureX(value);
            ctx.fillStyle = value % 20 ? '#acb6bd' : '#ebbf69';
            ctx.fillText(value, ...boardPoint(x, -21));
        }
        const replay = active.mode === 'practice' && !active.animation ? active.outcome : null;
        if (replay && active.replay < replay.frames.length - 1) {
            frame = replay.frames[active.replay];
        }
        const fallen = frame?.fallen ?? replay?.frames.at(-1)?.fallen ?? [];
        pins.forEach((pin, i) => {
            if (!fallen.includes(i)) circle(pin.x, pin.y, 3.5, i === 0 ? '#ff8b79' : '#efe3bf');
        });
        const target = active.mode === 'practice' ? targetIndex() : -1;
        if (replay && !frame) {
            line(replay.track, '#d8eddd', 3);
            if (goal() === 'pins') {
                line([active.objects[target], ...replay.frames.map(f => f.objects[target])], palette[active.objects[target].team], 4, true);
            }
            relevantBounces(replay).forEach((hit, i) => {
                circle(hit.x, hit.y, 12, '#17251b');
                ctx.fillStyle = '#ffdc93';
                ctx.font = 'bold 19px sans-serif';
                ctx.fillText(i + 1, ...boardPoint(hit.x, hit.y));
            });
        }
        const shown = frame?.objects ?? replay?.objects ?? active.objects;
        for (const [i, ball] of shown.entries()) {
            circle(ball.x, ball.y, engine.diameterFor(ball) / 2, palette[ball.team]);
            if (i === target && goal() === 'pins') circle(ball.x, ball.y, radius + 8, '#b8f1d0', true);
        }
        if (canPlay() && !replay) {
            const action = readShot();
            const start = engine.departure(action.y, action.long);
            const handle = { x: start.x + Math.cos(action.angle) * (22 + action.power * 1.8), y: start.y + Math.sin(action.angle) * (22 + action.power * 1.8) };
            const team = active.team ?? 'white';
            line([start, handle], palette[team], 3, true);
            circle(start.x, start.y, radius, palette[team], true);
        }
    }

    function relevantBounces(outcome) {
        const first = outcome.contacts[0];
        return first ? outcome.bounces.slice(0, first.rails) : outcome.bounces;
    }

    function reading(outcome) {
        const notes = relevantBounces(outcome).map((hit, i) => {
            const long = hit.rail === 'top' || hit.rail === 'bottom';
            const reference = long ? 8 * (width - radius - hit.x) / (width - 2 * radius) : engine.departureValue(hit.y);
            return 'Battuta ' + (i + 1) + (long ? ' sulla lunga ' + (hit.rail === 'top' ? 'destra' : 'sinistra') +
                ' guardando dalla partenza, a ' + format.format(reference) + ' intervalli dal tuo angolo' :
                (hit.rail === 'far' ? ' sulla corta opposta' : ' sulla corta di partenza') + ', riferimento ' + format.format(reference)) + '.';
        });
        return 'Partenza corta ' + format.format(active.inputs[0]) + ' · lunga ' + format.format(active.inputs[3]) + ' · Direzione ' + format.format(active.inputs[1]) +
            '° · Forza ' + format.format(active.inputs[2]) + '%. ' + notes.join(' ') +
            (goal() === 'pins' ? ' La traccia colorata segue il bersaglio, quella chiara segue la bianca.' : '');
    }

    function outcomeText(outcome) {
        const objective = goal();
        const result = engine.practiceResult(outcome, objective, targetIndex());
        const first = outcome.contacts[0];
        const cm = value => format.format(value / 4) + ' cm';
        const firstContact = !first ? 'Nessun contatto.' : 'Primo contatto con ' +
            ({jack: 'il boccino', red: 'una rossa', white: 'una bianca'}[first.team]) +
            ' dopo ' + first.rails + (first.rails === 1 ? ' sponda.' : ' sponde.');
        return (result.achieved ? 'Obiettivo raggiunto. ' : 'Obiettivo da riprovare. ') +
            'Birilli ' + outcome.points.white + ' a favore, ' + outcome.points.red + ' contro. ' +
            'Accosto a fine tiro ' + result.accosto.white + '–' + result.accosto.red + ' (bianco–rosso). ' +
            'La tua bianca è a ' + cm(result.gap) + ' dal boccino' +
            (Number.isFinite(result.rival) ? ', la rossa più vicina a ' + cm(result.rival) : '') + '. ' + firstContact;
    }

    function finishShot() {
        const { outcome, team, error, range } = active.animation;
        active.animation = null;
        active.outcome = outcome;
        if (active.mode === 'practice') {
            active.replay = outcome.frames.length - 1;
            $('shot-replay').max = active.replay;
            $('shot-replay').value = active.replay;
            $('replay-value').value = '100%';
            $('replay-rail').hidden = outcome.moments.rail === undefined;
            $('replay-contact').hidden = outcome.moments.contact === undefined;
            active.note = outcomeText(outcome);
        } else {
            active.objects = outcome.objects;
            active.remaining[team]--;
            const last = !active.remaining.white && !active.remaining.red;
            const result = engine.scoreMatchShot(active.points, outcome, active.goal, last);
            active.points = result.points;
            active.winner = result.winner;
            active.note = (error === null ? '' : 'Scarto AI ' + errorFormat.format(error) + '° su ±' + format.format(range) + '°. ') +
                (outcome.foul ? 'Boccetta bruciata. ' + outcome.foul + ' ' : '') + 'Birilli: ' + outcome.points.white + '–' + outcome.points.red + '.';
            active.ended = last || Boolean(active.winner);
            if (result.approach) active.note += ' Accosto: ' + result.approach.white + '–' + result.approach.red + '.';
            if (active.winner) active.note += ' Vince ' + name(active.winner) + '.';
            if (!active.ended) active.team = engine.nextTeam(active.objects, active.remaining, team);
        }
        refresh();
        scheduleOpponent();
    }

    function shoot(action, team, error = null, range = null) {
        cancelAim();
        const simulate = active.mode === 'practice' ? engine.run : engine.matchShot;
        const outcome = simulate(active.objects, action, team, true);
        active.animation = { outcome, team, error, range, started: performance.now(), frame: null };
        active.note = '';
        refresh();
        const duration = Math.min(1700, Math.max(650, outcome.frames.length * 22));
        function advance(now) {
            const animation = active.animation;
            if (now - animation.started >= duration) {
                finishShot();
                return;
            }
            const progress = Math.max(0, (now - animation.started) / duration);
            animation.frame = outcome.frames[Math.floor(progress * outcome.frames.length)];
            draw(animation.frame);
            raf = requestAnimationFrame(advance);
        }
        raf = requestAnimationFrame(advance);
    }

    function scheduleOpponent() {
        clearTimeout(pending);
        if (!visible || !aiTurn() || active.animation) return;
        const search = engine.matchPlan(active.objects, 'red', active.remaining, active.points, active.goal);
        function chooseShot() {
            const until = performance.now() + 14;
            let step;
            do { step = search.next(); } while (!step.done && performance.now() < until);
            if (!step.done) {
                pending = setTimeout(chooseShot, 0);
                return;
            }
            let action = step.value;
            if (!action) {
                const y = Array.from({ length: 81 }, (_, i) => engine.departureY(i / 2))
                    .find(candidate => engine.canLaunch(active.objects, candidate));
                action = { y, angle: Math.PI, power: 30 };
            }
            const range = ranges[$('ai-level').value];
            const noisy = engine.perturb(action.angle, range);
            shoot({ ...action, angle: noisy.angle }, 'red', noisy.error, range);
        }
        pending = setTimeout(chooseShot, 330);
    }

    function placement(point) {
        const moving = active.place === 'target' ? targetIndex() : active.place === 'jack' ?
            active.objects.findIndex(item => item.team === 'jack') : -1;
        const team = active.objects[moving]?.team ?? active.place;
        const safeObjects = active.objects.filter((_, i) => i !== moving);
        const size = engine.diameterFor({ team }) / 2;
        const allowed = point.x >= size && point.x <= width - size &&
            point.y >= size && point.y <= height - size &&
            safeObjects.every(item => engine.distance(item, point) > size + engine.diameterFor(item) / 2) &&
            pins.every(pin => engine.distance(pin, point) > size + 3);
        if (moving < 0 && safeObjects.length >= 9) {
            active.note = 'Sul tavolo ci sono già otto boccette.';
        } else if (allowed) {
            if (moving >= 0) active.objects[moving] = { ...point, team };
            else active.objects.push({ ...point, team });
            active.place = null;
            active.outcome = null;
            active.note = '';
        } else active.note = 'Scegli un punto libero sul panno.';
        refresh();
    }

    function pointOf(event) {
        const box = table.getBoundingClientRect();
        const x = (event.clientX - box.left) * table.width / box.width - margin;
        const y = (event.clientY - box.top) * table.height / box.height - margin;
        return portrait() ? { x: y, y: height - x } : { x, y };
    }
    const cancelAim = bindRailAim(table, {
        width, height, pointOf, available: () => visible && canPlay(),
        onHalf: true,
        pickStart(y, x) {
            active.inputs[3] = Math.max(40, Math.min(80, Math.round(engine.longValue(x) * 2) / 2));
            active.inputs[0] = Math.max(0, Math.min(40, Math.round(engine.departureValue(y) * 2) / 2));
            active.outcome = null;
            active.note = '';
            refresh();
        },
        origin: () => engine.departure(readShot().y, active.inputs[3]),
        aim(degrees, strength) {
            active.inputs[1] = Math.round(degrees * 10) / 10;
            active.inputs[2] = Math.round(strength * 2) / 2;
            active.outcome = null;
            refresh();
        },
        fire: () => $('match-shoot').click()
    });
    table.addEventListener('click', event => {
        if (active.place && !active.animation) placement(pointOf(event));
    });

    controls.forEach((input, i) => input.addEventListener('input', () => {
        cancelAim();
        active.inputs[i] = input.valueAsNumber;
        active.outcome = null;
        active.note = '';
        refresh();
    }));

    $('match-shoot').addEventListener('click', () => {
        const action = readShot();
        if (canPlay() && engine.canLaunch(active.objects, action.y, action.long)) shoot(action, active.team ?? 'white');
    });
    $('route-help').addEventListener('click', () => {
        if (!canPlay()) return;
        active.outcome = null;
        active.note = '';
        const job = engine.practiceShots(active.objects, goal(), targetIndex(), active.inputs[3]);
        search = job;
        refresh();
        function advanceSearch() {
            if (search !== job) return;
            const until = performance.now() + 14;
            do {
                const step = job.next();
                if (step.done) {
                    search = null;
                    if (step.value) {
                        const [position, direction, power] = step.value.inputs;
                        active.inputs = [position, -direction, power, step.value.action.long];
                        shoot(step.value.action, 'white');
                    } else {
                        active.note = 'Nessun tiro a punto trovato per questo obiettivo. Puoi provare a mano o cambiare la disposizione.';
                        refresh();
                    }
                    return;
                }
            } while (performance.now() < until);
            setTimeout(advanceSearch, 0);
        }
        setTimeout(advanceSearch, 0);
    });
    $('repeat-route').addEventListener('click', () => {
        active.outcome = null;
        active.note = '';
        refresh();
    });
    function seek(index) {
        active.replay = index;
        $('shot-replay').value = index;
        $('replay-value').value = Math.round(100 * index / (active.outcome.frames.length - 1)) + '%';
        draw();
    }
    $('shot-replay').addEventListener('input', event => seek(event.target.valueAsNumber));
    $('replay-rail').addEventListener('click', () => seek(active.outcome.moments.rail));
    $('replay-contact').addEventListener('click', () => seek(active.outcome.moments.contact));
    function resetPractice() {
        cancelAim();
        search = null;
        active.place = null;
        active.note = '';
        active.outcome = null;
        refresh();
    }
    $('practice-goal').addEventListener('change', resetPractice);
    $('pin-target').addEventListener('change', () => {
        active.targetIndex = +$('pin-target').value;
        resetPractice();
    });
    $('move-target').addEventListener('click', () => {
        search = null;
        cancelAim();
        active.place = active.place === 'target' ? null : 'target';
        active.outcome = null;
        active.note = '';
        refresh();
    });
    edit.querySelectorAll('[data-place]').forEach(button => button.addEventListener('click', () => {
        search = null;
        active.outcome = null;
        cancelAim();
        active.place = active.place === button.dataset.place ? null : button.dataset.place;
        active.note = '';
        refresh();
    }));
    $('clear-obstacles').addEventListener('click', () => {
        search = null;
        delete active.targetIndex;
        active.objects = active.objects.filter(item => item.team === 'jack');
        active.place = null;
        active.outcome = null;
        active.note = '';
        refresh();
    });
    $('new-match').addEventListener('click', () => setActive(freshMatch(active.mode)));
    $('match-goal').addEventListener('change', () => {
        if (!active.animation && active.round === 1 && active.remaining.white === 4 && active.remaining.red === 4) {
            active.goal = +$('match-goal').value;
            refresh();
        }
    });
    $('next-hand').addEventListener('click', () => {
        active.round++;
        startHand(active);
        refresh();
        scheduleOpponent();
    });
    inputs.forEach(input => {
        input.value = ranges[input.dataset.level];
        input.addEventListener('input', () => {
            if (!input.value || !input.validity.valid) return;
            ranges[input.dataset.level] = input.valueAsNumber;
            try { localStorage.setItem(storageKey, JSON.stringify(ranges)); } catch {}
        });
        input.addEventListener('change', () => { input.value = ranges[input.dataset.level]; });
    });

    return {
        open(mode) {
            visible = true;
            setActive(states.get(mode) ?? (mode === 'practice' ? freshPractice(0) : freshMatch(mode)));
        },
        close() {
        cancelAim();
            visible = false;
            search = null;
            clearTimeout(pending);
            cancelAnimationFrame(raf);
            if (active?.animation) finishShot();
        },
        refresh
    };
}
