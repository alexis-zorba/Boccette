'use strict';

function createBoccetteChallenge(engine, portrait) {
    const $ = id => document.getElementById(id);
    const table = $('challenge-table');
    const ctx = table.getContext('2d');
    const controls = [$('match-position'), $('match-angle'), $('match-power')];
    const [position, angle, power] = controls;
    const inputs = [...$('ai-settings').querySelectorAll('input[data-level]')];
    const choices = $('route-choices');
    const edit = $('board-editor');
    const states = new Map();
    const { width, height, radius, pins, other } = engine;
    const margin = 31;
    const palette = { white: '#fff3d4', red: '#ef796f', jack: '#f0c255' };
    const storageKey = 'boccette-ai-ranges-v1';
    const format = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
    const startInputs = [20, 0, 30];
    const scenarios = [
        {
            id: 'straight', name: 'Fermati corto',
            description: 'Accosto diretto. Se la linea verso il boccino è libera, allinea i centri e dosa la forza per fermarti a un diametro di boccetta. Toccare forte il boccino può regalare l’accosto all’avversario.',
            objects: [{ team: 'jack', x: 392, y: 363 }]
        },
        {
            id: 'bank', name: 'Specchio a una sponda',
            description: 'Se la via diretta è chiusa, rifletti il boccino oltre la lunga. A uguale distanza dalla sponda, il riferimento ideale è il punto medio. Sul tavolo simulato la perdita al rimbalzo dà il rapporto 4:5: se le proiezioni distano 4½ intervalli fra diamanti, mira dopo 2 dalla proiezione della partenza.',
            objects: [{ team: 'jack', x: 360, y: 253 }, { team: 'red', x: 688, y: 253 }, { team: 'red', x: 694, y: 284 }]
        },
        {
            id: 'short', name: 'Ritorno di corta',
            description: 'Quando conviene arrivare al boccino da dietro, usa la corta opposta. Rifletti il boccino oltre la corta e leggi il punto di mira fra i suoi quattro intervalli. Controlla che l’andata passi di fianco al bersaglio prima di raggiungerlo al ritorno.',
            objects: [{ team: 'jack', x: 360, y: 334 }, { team: 'red', x: 660, y: 305 }]
        },
        {
            id: 'double', name: 'Doppio specchio',
            description: 'Scegli le due sponde quando un solo rimbalzo attraversa un ostacolo. Rifletti prima sulla seconda, poi sulla prima. Leggi la battuta sui diamanti e verifica che la retta raggiunga davvero la sponda prevista prima dell’angolo.',
            objects: [{ team: 'jack', x: 383, y: 315 }, { team: 'red', x: 675, y: 293 }, { team: 'red', x: 702, y: 325 }, { team: 'white', x: 667, y: 355 }]
        },
        {
            id: 'pins', name: 'Linea del castello',
            description: 'Unisci il centro della boccetta avversaria al birillo che vuoi prendere. Immagina la tua boccetta dall’altro lato dell’avversaria su quella retta e mira al suo centro. Prima di tirare, controlla dove scappa la tua.',
            objects: [{ team: 'jack', x: 429, y: 158 }, { team: 'red', x: 663, y: 277 }]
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
    let ranges = { ...engine.defaults };
    try { ranges = engine.normalizeRanges(JSON.parse(localStorage.getItem(storageKey))); } catch {}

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
        const state = { mode, round: 1, limit: +$('match-rounds').value, points: { white: 0, red: 0 } };
        startHand(state);
        return state;
    }

    function setActive(state) {
        active = state;
        states.set(state.mode, state);
        refresh();
        scheduleOpponent();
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
        $('route-help').hidden = !practice;
        $('repeat-route').hidden = !practice || !active.outcome;
        $('match-bar').hidden = practice;
        $('match-rules').hidden = practice;
        $('ai-settings').hidden = active.mode !== 'ai';
        $('level-control').hidden = active.mode !== 'ai';
        $('challenge-title').textContent = scenario?.name ?? (active.mode === 'ai' ? 'Sfida AI' : 'Sfida locale');
        $('challenge-description').textContent = scenario?.description ??
            'Scegli la partenza, tocca il panno per mirare e regola la forza. Vince chi ha più punti dopo le mani previste.';
        scenarioButtons.forEach((button, i) => button.setAttribute('aria-pressed', practice && i === active.index));
        edit.querySelectorAll('[data-place]').forEach(button => {
            button.setAttribute('aria-pressed', active.place === button.dataset.place);
            button.disabled = Boolean(active.animation);
        });
    }

    function readShot() {
        return {
            y: engine.departureY(active.inputs[0]),
            angle: Math.PI - active.inputs[1] * Math.PI / 180,
            power: active.inputs[2]
        };
    }

    function aiTurn() {
        return active.mode === 'ai' && active.team === 'red' && !active.ended;
    }

    function canPlay() {
        return !active.animation && !active.ended && !aiTurn() && !active.place;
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
        $('match-angle-value').value = format.format(active.inputs[1]) + '°';
        $('match-power-value').value = format.format(active.inputs[2]) + '%';
        $('match-shoot').disabled = disabled || !engine.canLaunch(active.objects, readShot().y);
        $('route-help').disabled = disabled;
        $('next-hand').hidden = practice || !active.ended || active.round >= active.limit;
        $('new-match').disabled = Boolean(active.animation);
        $('clear-obstacles').disabled = Boolean(active.animation);
        if (!practice) {
            $('score-white').textContent = active.points.white;
            $('score-red').textContent = active.points.red;
            $('opponent-label').textContent = name('red');
            $('stock-white').textContent = active.remaining.white + ' boccette';
            $('stock-red').textContent = active.remaining.red + ' boccette';
        }
        let label = portrait() ? 'Partenza in basso.' : 'Partenza a destra.';
        if (active.animation) label = practice ? 'Tiro in corso.' : name(active.animation.team) + ' tira.';
        else if (active.place) label = active.place === 'jack' ? 'Tocca il panno per spostare il boccino.' : 'Tocca il panno per piazzare la boccetta.';
        else if (!practice && !active.ended) {
            label = 'Mano ' + active.round + '/' + active.limit + ' · ' + (ai ? 'L’AI sta scegliendo il tiro.' : 'Tocca a ' + name(active.team) + '. ' + label);
        } else if (!practice) label = 'Mano ' + active.round + '/' + active.limit + ' conclusa.';
        const status = label + (active.note ? ' ' + active.note : '');
        if ($('challenge-status').textContent !== status) $('challenge-status').textContent = status;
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
        ctx.font = '700 23px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i <= 4; i++) {
            const y = engine.departureY(i * 10);
            diamond(-6, y, i % 2);
            diamond(width + 6, y, i % 2);
            ctx.fillStyle = i % 2 ? '#acb6bd' : '#ebbf69';
            ctx.fillText(i * 10, ...boardPoint(width + 21, y));
        }
        const fallen = frame?.fallen ?? [];
        pins.forEach((pin, i) => {
            if (!fallen.includes(i)) circle(pin.x, pin.y, 3.5, i === 0 ? '#ff8b79' : '#efe3bf');
        });
        if (active.mode === 'practice' && active.outcome && !frame) {
            line(active.outcome.track, '#d8eddd', 3);
            active.outcome.bounces.forEach(point => circle(point.x, point.y, 5, '#d8eddd'));
        }
        for (const ball of frame?.objects ?? active.objects) {
            circle(ball.x, ball.y, ball.team === 'jack' ? 6.5 : radius, palette[ball.team]);
            if (ball.team === 'jack') circle(ball.x, ball.y, 13, '#f0c255', true);
        }
        if (canPlay()) {
            const action = readShot();
            const start = engine.departure(action.y);
            const handle = { x: start.x + Math.cos(action.angle) * 112, y: start.y + Math.sin(action.angle) * 112 };
            const team = active.team ?? 'white';
            line([start, handle], palette[team], 3, true);
            circle(start.x, start.y, radius, palette[team], true);
        }
    }

    function outcomeText(outcome) {
        const scenario = scenarios[active.index];
        const goal = scenario.id === 'custom' ? $('practice-goal').value : scenario.id;
        const hit = outcome.contacts[0]?.team === 'jack' ? outcome.contacts[0] : null;
        const first = outcome.bounces[0];
        let diamondNote = '';
        if (first?.rail === 'top' || first?.rail === 'bottom') {
            const number = 8 * (width - radius - first.x) / (width - 2 * radius);
            diamondNote = ' Prima battuta a ' + format.format(number) + ' intervalli fra diamanti dalla corta di partenza.';
        }
        if (first?.rail === 'far') diamondNote = ' Battuta sulla corta opposta al riferimento ' + format.format(engine.departureValue(first.y)) + '.';
        if (goal === 'bank' || goal === 'short' || goal === 'double') {
            const count = goal === 'double' ? 2 : 1;
            if (goal === 'short' && first?.rail !== 'far') return 'Cerca la corta opposta per colpire il boccino da dietro.';
            if (goal === 'bank' && first?.rail !== 'top' && first?.rail !== 'bottom') return 'Cerca il rimbalzo su una sponda lunga.';
            if (hit?.rails === count) return 'Boccino raggiunto dopo ' + count + (count === 1 ? ' sponda.' : ' sponde.') + diamondNote;
            return hit ? 'Boccino raggiunto dopo ' + hit.rails + ' rimbalzi. Cercane ' + count + '.' :
                'Il boccino non è stato il primo contatto. Prova a cambiare la battuta.';
        }
        const cue = outcome.objects.at(-1);
        const jack = outcome.objects.find(item => item.team === 'jack');
        const cm = engine.distance(cue, jack) / 4;
        if (goal === 'straight' && cm <= 10 && !outcome.bounces.length && !outcome.points.red) {
            return 'Accosto diretto riuscito. Distanza tra i centri ' + format.format(cm) + ' cm.';
        }
        const pinsText = 'Birilli: ' + outcome.points.white + ' a favore, ' + outcome.points.red + ' contro.';
        const contact = goal === 'contact' ? (hit ? 'Boccino colpito per primo. ' : 'Il boccino non è stato il primo contatto. ') : '';
        return contact + pinsText + ' Distanza finale dal boccino ' + format.format(cm) + ' cm.' + diamondNote;
    }

    function finishShot() {
        const { outcome, team, error, range } = active.animation;
        active.animation = null;
        active.outcome = outcome;
        if (active.mode === 'practice') {
            active.note = outcomeText(outcome);
        } else {
            active.objects = outcome.objects;
            active.remaining[team]--;
            for (const color of ['white', 'red']) active.points[color] += outcome.points[color];
            active.note = (error === null ? '' : 'Scarto AI ' + (error >= 0 ? '+' : '') + format.format(error) + '° su ±' + format.format(range) + '°. ') +
                'Birilli: ' + outcome.points.white + '–' + outcome.points.red + '.';
            const next = engine.nextTeam(active.objects, active.remaining, team);
            if (next) active.team = next;
            else {
                active.ended = true;
                const approach = engine.measure(active.objects);
                for (const color of ['white', 'red']) active.points[color] += approach[color];
                active.note += ' Accosto: ' + approach.white + '–' + approach.red + '.';
                if (active.round === active.limit) {
                    const diff = active.points.white - active.points.red;
                    active.note += diff === 0 ? ' Parità.' : ' Vince ' + name(diff > 0 ? 'white' : 'red') + '.';
                }
            }
        }
        refresh();
        scheduleOpponent();
    }

    function shoot(action, team, error = null, range = null) {
        const outcome = engine.run(active.objects, action, team, true);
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
        pending = setTimeout(() => {
            let action = engine.plan(active.objects, 'red');
            if (!action) {
                const y = Array.from({ length: 81 }, (_, i) => engine.departureY(i / 2))
                    .find(candidate => engine.canLaunch(active.objects, candidate));
                action = { y, angle: Math.PI, power: 30 };
            }
            const range = ranges[$('ai-level').value];
            const noisy = engine.perturb(action.angle, range);
            shoot({ ...action, angle: noisy.angle }, 'red', noisy.error, range);
        }, 330);
    }

    function placement(point) {
        const team = active.place;
        const safeObjects = active.objects.filter(item => team !== 'jack' || item.team !== 'jack');
        const size = team === 'jack' ? 6.5 : radius;
        const allowed = point.x >= size && point.x <= width - size &&
            point.y >= size && point.y <= height - size &&
            safeObjects.every(item => engine.distance(item, point) > size + (item.team === 'jack' ? 6.5 : radius)) &&
            pins.every(pin => engine.distance(pin, point) > size + 3);
        if (team !== 'jack' && safeObjects.length >= 9) {
            active.note = 'Sul tavolo ci sono già otto boccette.';
        } else if (allowed) {
            active.objects = [...safeObjects, { ...point, team }];
            active.place = null;
            active.outcome = null;
            active.note = '';
        } else active.note = 'Scegli un punto libero sul panno.';
        refresh();
    }

    table.addEventListener('click', event => {
        if (active.animation || active.ended || aiTurn()) return;
        const box = table.getBoundingClientRect();
        const x = (event.clientX - box.left) * table.width / box.width - margin;
        const y = (event.clientY - box.top) * table.height / box.height - margin;
        const point = portrait() ? { x: y, y: height - x } : { x, y };
        if (active.place) {
            placement(point);
            return;
        }
        if (point.y < -10 || point.y > height + 10 || point.x < 0 || point.x > width + 16) return;
        if (point.x > width - 32) {
            active.inputs[0] = Math.max(0, Math.min(40, Math.round(engine.departureValue(point.y) * 2) / 2));
        } else {
            const start = engine.departure(readShot().y);
            active.inputs[1] = Math.max(-88, Math.min(88, Math.round(Math.atan2(point.y - start.y, start.x - point.x) * 1800 / Math.PI) / 10));
        }
        active.outcome = null;
        active.note = '';
        refresh();
    });

    controls.forEach((input, i) => input.addEventListener('input', () => {
        active.inputs[i] = input.valueAsNumber;
        active.outcome = null;
        active.note = '';
        refresh();
    }));

    $('match-shoot').addEventListener('click', () => {
        const action = readShot();
        if (canPlay() && engine.canLaunch(active.objects, action.y)) shoot(action, active.team ?? 'white');
    });
    $('route-help').addEventListener('click', () => {
        const scenario = scenarios[active.index];
        const goal = scenario.id === 'custom' ? $('practice-goal').value : scenario.id;
        const suggested = engine.plan(active.objects, 'white', goal);
        if (suggested) {
            const degrees = 180 - suggested.angle * 180 / Math.PI;
            active.inputs = [
                Math.round(engine.departureValue(suggested.y) * 2) / 2,
                Math.round((degrees > 180 ? degrees - 360 : degrees) * 10) / 10,
                Math.round(suggested.power * 2) / 2
            ];
            active.note = 'Proposta del simulatore caricata. Provala con «Tira».';
            active.outcome = null;
        } else active.note = 'Non ho trovato un tiro partendo da una posizione libera.';
        refresh();
    });
    $('repeat-route').addEventListener('click', () => {
        active.outcome = null;
        active.note = '';
        refresh();
    });
    edit.querySelectorAll('[data-place]').forEach(button => button.addEventListener('click', () => {
        active.place = active.place === button.dataset.place ? null : button.dataset.place;
        active.note = '';
        refresh();
    }));
    $('clear-obstacles').addEventListener('click', () => {
        active.objects = active.objects.filter(item => item.team === 'jack');
        active.place = null;
        active.outcome = null;
        active.note = '';
        refresh();
    });
    $('new-match').addEventListener('click', () => setActive(freshMatch(active.mode)));
    $('match-rounds').addEventListener('change', () => {
        if (!active.animation && active.round === 1 && active.remaining.white === 4 && active.remaining.red === 4) {
            active.limit = +$('match-rounds').value;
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
            visible = false;
            clearTimeout(pending);
            cancelAnimationFrame(raf);
            if (active?.animation) finishShot();
        },
        refresh
    };
}
