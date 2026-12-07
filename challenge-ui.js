'use strict';

function createBoccetteChallenge(engine, portrait, exampleEngine = engine) {
    const $ = id => document.getElementById(id);
    const table = $('challenge-table');
    const view = new TrainingTableView(table, portrait);
    const controls = [$('match-position'), $('match-angle'), $('match-power'), $('match-long')];
    const [position, angle, power] = controls;
    const inputs = [...$('ai-settings').querySelectorAll('input[data-level]')];
    const choices = $('route-choices');
    const edit = $('board-editor');
    const states = new Map();
    const { width, height, radius, pins, other } = engine;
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
            objects: [{ team: 'jack', x: 240, y: 175 }, { team: 'red', x: 688, y: 253 }, { team: 'red', x: 694, y: 284 }]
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
            objects: [{ team: 'jack', x: 429, y: 158 }, { team: 'red', x: 448, y: 252 }]
        },
        {
            id: 'custom', name: 'Leggi il tavolo',
            description: 'Metti il boccino dove vuoi e aggiungi boccette. Prima confronta il tiro diretto e le sponde, poi scegli se accostare o cercare il castello. Usa i diamanti per tenere a mente il punto di battuta.',
            objects: [{ team: 'jack', x: 400, y: 280 }]
        }
    ];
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

    function startHand(state, openingTeam = state.round % 2 ? 'white' : 'red') {
        const jack = { team: 'jack', x: 320 + Math.random() * 155, y: 95 + Math.random() * (height - 190) };
        Object.assign(state, { objects: [jack], remaining: { white: 4, red: 4 }, team: openingTeam,
            inputs: [...startInputs], note: '', ended: false, outcome: null });
    }

    function freshMatch(mode) {
        const state = { mode, round: 1, goal: +$('match-goal').value, turns:$('match-turns').value, points: { white: 0, red: 0 } };
        startHand(state);
        return state;
    }

    function setActive(state) {
        cancelAim();
        search = null;
        active = state;
        states.set(state.mode, state);
        if (state.goal) { $('match-goal').value = state.goal; $('match-turns').value = state.turns; }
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
            if (active.animation) return;
            setActive(freshPractice(i));
            $('practice-guide').closest('.lesson-intro').scrollIntoView({block: 'nearest'});
        });
        choices.append(button);
        return button;
    });

    function layout() {
        const practice = active.mode === 'practice';
        const scenario = practice ? scenarios[active.index] : null;
        choices.hidden = !practice;
        edit.hidden = scenario?.id !== 'custom';
        $('practice-guide').hidden = !practice;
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
        $('open-tuning').disabled = Boolean(active.animation || search || ai);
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
        let label = trainingCamera.mode === 'orbit' && trainingCamera.angle ? 'Partenza dalla corta evidenziata.' :
            trainingCamera.mode !== 'top' || portrait() ? 'Partenza in basso.' : 'Partenza a destra.';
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

    const circle = (...args) => view.disc(...args);
    const line = (points,color,weight,dashed) => view.line(points,color,weight,dashed ? [12,10] : []);
    function draw(frame) {
        if (!visible || !active) return;
        view.board(width,height,radius);
        const replay = active.mode === 'practice' && !active.animation ? active.outcome : null;
        if (replay && active.replay < replay.frames.length - 1) {
            frame = replay.frames[active.replay];
        }
        const fallen = frame?.fallen ?? replay?.frames.at(-1)?.fallen ?? [];
        pins.forEach((pin, i) => {
            if (!fallen.includes(i)) view.pin(pin, i === 0 ? '#ff8b79' : '#efe3bf');
        });
        const target = active.mode === 'practice' ? targetIndex() : -1;
        if (replay && !frame) {
            line(replay.track, '#d8eddd', 3);
            if (goal() === 'pins') {
                line([active.objects[target], ...replay.frames.map(f => f.objects[target])], palette[active.objects[target].team], 4, true);
            }
            relevantBounces(replay).forEach((hit, i) => {
                circle(hit.x, hit.y, 12, '#17251b');
                view.label(i+1,hit.x,hit.y,'#ffdc93',19);
            });
        }
        const shown = frame?.objects ?? replay?.objects ?? active.objects;
        for (const [i, ball] of shown.entries()) {
            view.ball(ball.x, ball.y, engine.diameterFor(ball) / 2, palette[ball.team]);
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
        if (outcome.foul) return 'Boccetta bruciata. ' + outcome.foul;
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
        const before = active.points;
        let summary;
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
            const achieved = engine.practiceResult(outcome, goal(), targetIndex()).achieved;
            summary = {label:scenarios[active.index].name,title:outcome.foul ? 'Boccetta bruciata!' : achieved ? 'Obiettivo raggiunto!' : 'Riprova il tiro',
                detail:active.note,button:'Guarda il replay'};
        } else {
            const previouslyAtPoint = engine.measure(active.objects)[team] > 0;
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
            if (!active.ended) active.team = engine.nextTeam(active.objects, active.remaining, team, outcome.foul, active.turns);
            const lead = active.points.white-active.points.red;
            const gain = {white:active.points.white-before.white, red:active.points.red-before.red};
            const ownPins = outcome.pinHits.filter(hit => hit.owner === team).map(hit => hit.pin);
            const row = ownPins.length === 3 && ownPins.includes(0) && [[1,2],[3,4]].some(pair => pair.every(pin => ownPins.includes(pin)));
            let title = 'Tiro concluso';
            if (active.winner) title = 'Vince ' + name(active.winner) + '!';
            else if ((before.white-before.red)*lead < 0) title = 'C’è il sorpasso!';
            else if (outcome.foul) title = 'Boccetta bruciata!';
            else if (row) title = 'Filotto!';
            else if (outcome.points[team] >= 5) title = 'Gran colpo!';
            else if (outcome.points[engine.other(team)]) title = 'Punti bevuti!';
            else if (result.approach) title = 'Mano conclusa!';
            else if (!previouslyAtPoint && engine.measure(active.objects)[team] > 0) {
                title = 'Prende punto!';
                active.note += ' ' + name(team) + ' è più vicino al pallino. L’accosto si assegna a fine mano.';
            }
            summary = {label:'Mano ' + active.round + ' · Tiro di ' + name(team),title,detail:active.note,points:gain,total:active.points,red:name('red'),
                button:active.winner ? 'Rivedi il tavolo' : last ? 'Prossima mano' : 'Tocca a ' + name(active.team),
                resume:() => { if (!visible) return; if (last && !active.winner) $('next-hand').click(); else scheduleOpponent(); }};

        }
        refresh();
        if (visible) showTrainingResult(summary);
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
        const search = engine.matchPlan(active.objects, 'red', active.remaining, active.points, active.goal, active.turns);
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

    const pointOf = event => view.pick(event);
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
    $('practice-guide').addEventListener('click', () => {
        const id = goal();
        const sample = scenarios.find(scenario => scenario.id === id);
        const objects = sample?.objects ?? [{ team: 'jack', x: 370, y: 185 }, { team: 'red', x: 445, y: 220 }];
        const settings = { straight: [15, 0.2, 19.5], bank: [5, 37.7, 27.5], short: [2.5, 6.6, 36],
            double: [12.5, -16.4, 38], pins: [27.5, -2.7, 43.5], approach: [35, -6.8, 20], contact: [22.5, -25.9, 39] };
        const [position, direction, power] = settings[id];
        const y = exampleEngine.departureY(position), start = exampleEngine.departure(y);
        const trial = exampleEngine.run(objects, { y, angle: Math.PI + direction * Math.PI / 180, power }, 'white', true);
        const first = trial.contacts[0], rails = first ? trial.bounces.slice(0, first.rails) : trial.bounces;
        const contact = first ? trial.frames[trial.moments.contact].objects.at(-1) : trial.objects.at(-1);
        const target = id === 'pins' ? objects[1] : objects[0];
        const route = [start, ...rails, contact];
        let pinAim;
        if (id === 'pins' && rails.length && trial.pinHits.length) {
            const pin = pins[trial.pinHits[0].pin];
            const gap = exampleEngine.distance(target, pin);
            const ghost = {x: target.x - 2*radius*(pin.x-target.x)/gap, y: target.y - 2*radius*(pin.y-target.y)/gap};
            const reflectedX = 2*radius - ghost.x;
            const idealY = start.y + (ghost.y-start.y)*(radius-start.x)/(reflectedX-start.x);
            pinAim = {pin, ghost, radius, ghostReading: format.format(exampleEngine.departureValue(ghost.y)),
                idealReading: format.format(exampleEngine.departureValue(idealY)), railReading: format.format(exampleEngine.departureValue(rails[0].y)),
                points: trial.points.white};
        }
        openTechniqueGuide(id, sample?.name ?? (id === 'approach' ? 'Leggi il tavolo · Accostare' : 'Leggi il tavolo · Colpire il boccino'), {
            start, target, objects, route, aiming: route.slice(0, 2), marks: rails.map((hit, i) => ({ ...hit, label: String(i + 1) })),
            pinAim, construction: pinAim ? [pinAim.ghost, target, pinAim.pin] : [],
            targetPath: id === 'pins' ? trial.frames.map(f => f.objects[1]) : [],
            reading: 'Esempio con i valori di base di Preferenze tiro. Partenza sulla corta ' + format.format(position) + ', lunga 40. Direzione ' + format.format(direction) +
                '°, forza ' + format.format(power) + '%.'
        });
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
    $('match-turns').addEventListener('change', () => {
        if (!active.animation && active.round === 1 && active.remaining.white === 4 && active.remaining.red === 4) active.turns = $('match-turns').value;
    });
    $('match-goal').addEventListener('change', () => {
        if (!active.animation && active.round === 1 && active.remaining.white === 4 && active.remaining.red === 4) {
            active.goal = +$('match-goal').value;
            refresh();
        }
    });
    $('next-hand').addEventListener('click', () => {
        active.round++;
        startHand(active, active.turns === 'alternate' ? engine.other(active.team) : undefined);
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
        retune(nextEngine) {
            engine = nextEngine;
            search = null;
            refresh();
            if (visible && !document.getElementById('shot-dialog').open) scheduleOpponent();
        },
        refresh
    };
}
