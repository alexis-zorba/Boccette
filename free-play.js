'use strict';

function createFreePlay(makeEngine, portrait) {
    const $ = id => document.getElementById(id);
    const table = $('free-table');
    const view = new TrainingTableView(table, portrait);
    const ctx = view.ctx;
    const rack = [...document.querySelectorAll('[data-free-piece]')];
    const colors = { white: '#fff3d4', red: '#ef796f', jack: getComputedStyle(table).getPropertyValue('--pallino').trim() };
    const names = { white: 'una bianca', red: 'una rossa', jack: 'il pallino' };
    let engine = makeEngine({});
    let pieces = [{ team: 'white', x: 875, y: 180 }];
    let cue = pieces[0], angle = Math.PI, aimDistance = 0;
    const format = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
    const shotLength = 50; // Original free-table launch speed: pointer distance in table pixels / 50.
    let visible = false, armed = null, gesture = null, choosingAim = false;
    let preview = null, last = null, playing = null, raf = 0;
    let aimFrame = 0;

    function say(text) { $('message').textContent = text; }
    function valid(ball, point, layout = pieces, e = engine) {
        const r = e.diameterFor(ball) / 2;
        return point.x >= r && point.x <= e.width - r && point.y >= r && point.y <= e.height - r &&
            layout.every(item => item === ball || e.distance(item, point) >= r + e.diameterFor(item) / 2) &&
            e.pins.every(pin => e.distance(pin, point) >= r + 3);
    }

    function shot() {
        if (!preview) {
            const order = [...pieces.filter(p => p !== cue), cue];
            const result = engine.run(order.slice(0, -1), { start: cue, angle, launchSpeed: aimDistance / shotLength }, 'white', true);
            preview = { order, result, angle, aimDistance, start: order.map(({ x, y }) => ({ x, y })) };
        }
        return preview;
    }

    function path(frames, index, from, to, color, dashed) {
        if (from === undefined || from >= to) return;
        view.line(frames.slice(from,to+1).map(frame => frame.objects[index]), color, 3, dashed ? [8,5] : []);
    }

    function draw() {
        if (!visible) return;
        const recorded = playing?.shot ?? last;
        const origin = gesture?.ball === cue && gesture.point && !gesture.aiming ? gesture.point : recorded?.start.at(-1) ?? cue;
        const length = recorded?.aimDistance ?? aimDistance;
        const heading = recorded?.angle ?? angle;
        const degrees = Math.atan2(-Math.sin(heading), -Math.cos(heading)) * 180 / Math.PI;
        const along = engine.longValue(origin.x);
        const across = engine.departureValue(origin.y);
        $('free-x').value = along;
        $('free-y').value = across;
        $('free-angle').value = degrees;
        $('free-power').value = 100 * length / Math.hypot(engine.width, engine.height);
        $('free-origin').textContent = 'Corta ' + format.format(+$('free-y').value) + ' · lunga ' + $('free-x').value.replace('.', ',');
        $('free-direction').textContent = format.format(+$('free-angle').value) + '°';
        $('free-strength').textContent = format.format(+$('free-power').value) + '%';
        const showCue = $('showGhost').checked, showHit = $('show-hit').checked;
        const data = recorded ?? (aimDistance && (!gesture || gesture.aiming) && !armed && (showCue || showHit) ? shot() : null);
        const result = data?.result;
        const end = playing ? playing.frame : (result?.frames.length ?? 1) - 1;
        const frame = playing ? result.frames[end] : null;
        view.board(engine.width, engine.height, engine.radius);
        const fallen = frame?.fallen ?? (last ? result.frames.at(-1).fallen : []);
        engine.pins.forEach((pin, i) => {
            if (!fallen.includes(i)) view.pin(pin, i ? '#fff3d4' : '#f76c63');
        });
        if (result) {
            if (showCue) path(result.frames, data.order.length - 1, 0, end, colors.white, false);
            const hit = result.contacts[0];
            if (showHit && hit) path(result.frames, hit.index, result.moments.contact, end, colors[hit.team], true);
        }
        const shown = frame?.objects ?? pieces;
        for (const ball of shown) {
            const p = gesture?.ball === ball && !gesture.aiming && gesture.moved && gesture.point ? gesture.point : ball;
            view.ball(p.x, p.y, engine.diameterFor(ball) / 2, colors[ball.team]);
        }
        if (gesture?.fresh && gesture.point) {
            ctx.globalAlpha = 0.72;
            view.ball(gesture.point.x, gesture.point.y, engine.diameterFor(gesture.ball) / 2, colors[gesture.ball.team]);
            ctx.globalAlpha = 1;
        }
        if (!playing && (!gesture || gesture.aiming)) {
            view.disc(cue.x, cue.y, engine.radius + 4, '#a7e4c3', true);
            if (!last && aimDistance > 0) {
                view.line([cue, {x:cue.x + aimDistance*Math.cos(angle), y:cue.y + aimDistance*Math.sin(angle)}], '#a7e4c3', 2);
            }
        }
    }

    function controls() {
        const busy = Boolean(playing);
        if (visible) $('open-tuning').disabled = busy;
        for (const id of ['free-x', 'free-y', 'free-angle', 'free-power']) $(id).disabled = busy || !!armed;
        for (const button of rack) {
            const team = button.dataset.freePiece;
            if (team === 'jack') button.textContent = pieces.some(b => b.team === 'jack') ? 'Sposta pallino' : '+ Pallino';
            button.disabled = busy || (team !== 'jack' && pieces.filter(b => b.team === team).length >= 4);
            button.setAttribute('aria-pressed', String(armed === team));
        }
        $('free-shoot').disabled = busy || !!armed || !aimDistance || !!last;
        $('free-repeat').hidden = !last || busy;
        $('controls').querySelector('button').disabled = busy;
        draw();
    }

    function invalidate() {
        last = null;
        preview = null;
        say('');
    }

    for (const id of ['free-x', 'free-y', 'free-angle', 'free-power']) {
        $(id).addEventListener('input', () => {
            if (playing || armed) return;
            choosingAim = false;
            invalidate();
            if (id === 'free-angle') angle = Math.PI + $(id).valueAsNumber * Math.PI / 180;
            else if (id === 'free-power') aimDistance = $(id).valueAsNumber * Math.hypot(engine.width, engine.height) / 100;
            else {
                const p = { x: cue.x, y: cue.y };
                if (id === 'free-x') p.x = engine.departureX($(id).valueAsNumber);
                else p.y = engine.departureY($(id).valueAsNumber);
                if (valid(cue, p)) Object.assign(cue, p);
                else say('La posizione è occupata.');
            }
            controls();
        });
    }

    const pointOf = event => view.pick(event);

    function aimAt(point) {
        const dx = point.x - cue.x, dy = point.y - cue.y;
        const degrees = Math.round(Math.atan2(-dy, -dx) * 1800 / Math.PI) / 10;
        const diagonal = Math.hypot(engine.width, engine.height);
        const percent = Math.round(10 * pointerPower(Math.hypot(dx, dy), diagonal)) / 10;
        angle = Math.PI + degrees * Math.PI / 180;
        aimDistance = percent * diagonal / 100;
        preview = null;
        $('free-shoot').disabled = aimDistance === 0;
        if (!aimFrame) aimFrame = requestAnimationFrame(() => { aimFrame = 0; draw(); });
    }

    function onCloth(p) {
        return p.x >= 0 && p.y >= 0 && p.x <= engine.width && p.y <= engine.height;
    }

    function nearest(event) {
        let best = null, gap = Infinity;
        for (const ball of pieces) {
            const centre = view.project(ball.x,ball.y,view.flat ? 0 : engine.diameterFor(ball)/2);
            const box = table.getBoundingClientRect();
            const scale = box.width/table.width;
            const distance = Math.hypot(event.clientX-box.left-centre.x*scale,event.clientY-box.top-centre.y*scale);
            if (distance < gap && distance <= Math.max(engine.diameterFor(ball)*centre.scale*scale/2, 13)) {
                best = ball;
                gap = distance;
            }
        }
        return best;
    }

    function arm(team) {
        armed = armed === team ? null : team;
        choosingAim = false;
        say(armed ? 'Tocca un punto libero sul panno per posizionare ' + names[team] + '.' : '');
        controls();
    }

    function down(event) {
        if (!event.isPrimary || event.button !== 0 || playing || gesture) return;
        const origin = event.currentTarget;
        const point = pointOf(event);
        if (origin === table && !onCloth(point) && !nearest(event)) return;
        const team = origin.dataset.freePiece ?? armed;
        const existing = team === 'jack' ? pieces.find(p => p.team === 'jack') : null;
        const ball = team ? existing ?? { team } : nearest(event);
        gesture = { id: event.pointerId, origin, ball, aiming: choosingAim && !team, fresh: !!team && !existing, rackTeam: origin.dataset.freePiece,
            placing: Boolean(team), x: event.clientX, y: event.clientY, moved: false };
        if (gesture.aiming) aimAt(point);
        origin.setPointerCapture(event.pointerId);
        event.preventDefault();
    }

    function move(event) {
        if (!gesture) {
            if (choosingAim && !playing && event.currentTarget === table && event.pointerType !== 'touch') aimAt(pointOf(event));
            return;
        }
        if (event.pointerId !== gesture.id) return;
        const g = gesture;
        g.moved ||= Math.hypot(event.clientX - g.x, event.clientY - g.y) > 3;
        if (!g.moved) return;
        g.point = pointOf(event);
        if (g.aiming) {
            if (onCloth(g.point)) aimAt(g.point);
            return;
        }
        draw();
    }

    function up(event) {
        if (!gesture || event.pointerId !== gesture.id) return;
        move(event);
        const g = gesture;
        gesture = null;
        const p = pointOf(event);
        if (g.aiming) {
            if (onCloth(p)) {
                if (!g.moved && g.ball === cue) {
                    choosingAim = false;
                    aimDistance = 0;
                    preview = null;
                    say('');
                } else {
                    aimAt(p);
                    if (aimDistance > 0) launch();
                }
            }
            controls();
            return;
        }
        if (g.rackTeam && !g.moved) { arm(g.rackTeam); return; }
        if (!g.placing && g.ball && g.moved && document.elementFromPoint(event.clientX, event.clientY)?.closest('.free-rack')) {
            const otherWhite = pieces.find(b => b !== g.ball && b.team === 'white');
            if (g.ball === cue && !otherWhite) {
                say('Sul tavolo serve almeno una bianca da tirare.');
            } else {
                invalidate();
                pieces = pieces.filter(b => b !== g.ball);
                if (cue === g.ball) cue = otherWhite;
                choosingAim = false;
            }
            controls();
            return;
        }
        if (g.placing || (g.ball && g.moved)) {
            if (valid(g.ball, p)) {
                invalidate();
                Object.assign(g.ball, p);
                if (g.fresh) pieces.push(g.ball);
                armed = null;
                choosingAim = false;
            } else {
                say('Scegli uno spazio libero sul panno, fuori dal castello.');
            }
        } else if (g.ball?.team === 'white' && !choosingAim) {
            invalidate();
            cue = g.ball;
            choosingAim = true;
            aimDistance = 0;
            say('Allontanati dalla bianca per aumentare la forza. Clicca o solleva il dito per tirare. Tocca di nuovo la bianca per annullare.');
        } else {
            invalidate();
            choosingAim = false;
            const target = g.ball ?? p;
            aimAt(target);
        }
        controls();
    }

    for (const element of [table, ...rack]) {
        element.addEventListener('pointerdown', down);
        element.addEventListener('pointermove', move);
        element.addEventListener('pointerup', up);
        element.addEventListener('lostpointercapture', event => {
            if (gesture?.id === event.pointerId) { gesture = null; draw(); }
        });
    }
    rack.forEach(button => button.addEventListener('click', event => {
        if (event.detail === 0) arm(button.dataset.freePiece);
    }));

    function finish() {
        const data = playing.shot;
        data.order.forEach((ball, i) => Object.assign(ball, data.result.objects[i]));
        playing = null;
        preview = null;
        last = data;
        const hit = data.result.contacts[0];
        const accosto = pieces.some(p => p.team === 'jack') ? engine.measure(pieces) : null;
        say((hit ? 'Hai colpito ' + names[hit.team] + '.' : 'Nessuna palla colpita.') +
            ' Birilli a favore ' + data.result.points.white + ', contro ' + data.result.points.red +
            '.' + (accosto ? ' Accosto in questa posizione (bianco–rosso) ' + accosto.white + '–' + accosto.red + '.' : ''));
        controls();
        if (visible) showTrainingResult({label:'Gioco libero', title:hit ? 'Contatto!' : 'Tiro concluso',
            detail:$('message').textContent, points:data.result.points});
    }
    function launch() {
        if (playing || armed || gesture || !aimDistance || last) return;
        choosingAim = false;
        const data = shot();
        last = null;
        const frames = data.result.frames.length;
        const duration = Math.max(650, Math.min(3000, frames * 12));
        const start = performance.now();
        playing = { shot: data, frame: 0 };
        say('Tiro in corso.');
        controls();
        function advance(now) {
            const progress = (now - start) / duration;
            if (progress >= 1) { finish(); return; }
            playing.frame = Math.max(0, Math.floor(progress * (frames - 1)));
            draw();
            raf = requestAnimationFrame(advance);
        }
        raf = requestAnimationFrame(advance);
    }
    $('free-shoot').addEventListener('click', launch);
    $('free-repeat').addEventListener('click', () => {
        last.order.forEach((ball, i) => Object.assign(ball, last.start[i]));
        invalidate();
        controls();
    });
    for (const id of ['showGhost', 'show-hit']) $(id).addEventListener('change', draw);

    const resize = draw;
    $('controls').addEventListener('submit', event => {
        event.preventDefault();
        if (playing) return;
        const updated = makeEngine({ width: +$('tableWidth').value * 4, height: +$('tableLength').value * 4 });
        const layout = pieces.map(p => ({ team: p.team, x: p.x * updated.width / engine.width, y: p.y * updated.height / engine.height }));
        if (!layout.every(p => valid(p, p, layout, updated))) {
            say('Con queste misure alcuni pezzi si sovrappongono o toccano il bordo o il castello. Spostali prima di ridurre il tavolo.');
            return;
        }
        pieces.forEach((p, i) => Object.assign(p, layout[i]));
        engine = updated;
        invalidate();
        resize();
        controls();
    });
    return { resize, retune() {
        engine = makeEngine({width:engine.width,height:engine.height});
        preview = null;
        controls();
    }, setVisible(value) {
        visible = value;
        gesture = null;
        choosingAim = false;
        if (playing && !visible) { cancelAnimationFrame(raf); finish(); }
        if (visible) controls();
    } };
}
