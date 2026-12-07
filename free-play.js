'use strict';

function createFreePlay(makeEngine, portrait) {
    const $ = id => document.getElementById(id);
    const table = $('free-table');
    const ctx = table.getContext('2d');
    const rack = [...document.querySelectorAll('[data-free-piece]')];
    const colors = { white: '#fff3d4', red: '#ef796f', jack: getComputedStyle(table).getPropertyValue('--pallino').trim() };
    const names = { white: 'una bianca', red: 'una rossa', jack: 'il pallino' };
    let engine = makeEngine({});
    let pieces = [{ team: 'white', x: 875, y: 180 }];
    let cue = pieces[0], angle = Math.PI;
    let visible = false, armed = null, gesture = null, choosingAim = false;
    let preview = null, last = null, playing = null, raf = 0;
    let scale = 1;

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
            const result = engine.run(order.slice(0, -1), { start: cue, angle, power: +$('free-power').value }, 'white', true);
            preview = { order, result, start: order.map(({ x, y }) => ({ x, y })) };
        }
        return preview;
    }

    function circle(x, y, radius, color, outline = false) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        if (outline) {
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.stroke();
        } else {
            ctx.fillStyle = color;
            ctx.fill();
        }
    }

    function path(frames, index, from, to, color, dashed) {
        if (from === undefined || from >= to) return;
        ctx.beginPath();
        ctx.setLineDash(dashed ? [8, 5] : []);
        ctx.lineWidth = 3;
        ctx.strokeStyle = color;
        const start = frames[from].objects[index];
        ctx.moveTo(start.x, start.y);
        for (let i = from + 1; i <= to; i++) {
            const p = frames[i].objects[index];
            ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
    }

    function draw() {
        if (!visible) return;
        const showCue = $('showGhost').checked, showHit = $('show-hit').checked;
        const data = playing?.shot ?? last ?? ((!gesture && !armed && (showCue || showHit)) ? shot() : null);
        const result = data?.result;
        const end = playing ? playing.frame : (result?.frames.length ?? 1) - 1;
        const frame = playing ? result.frames[end] : null;
        ctx.fillStyle = '#205b40';
        ctx.fillRect(0, 0, table.width, table.height);
        const fallen = frame?.fallen ?? (last ? result.frames.at(-1).fallen : []);
        engine.pins.forEach((pin, i) => {
            if (!fallen.includes(i)) circle(pin.x, pin.y, 3.5, i ? '#fff3d4' : '#f76c63');
        });
        if (result) {
            if (showCue) path(result.frames, data.order.length - 1, 0, end, colors.white, false);
            const hit = result.contacts[0];
            if (showHit && hit) path(result.frames, hit.index, result.moments.contact, end, colors[hit.team], true);
        }
        const shown = frame?.objects ?? pieces;
        for (const ball of shown) {
            const p = gesture?.ball === ball && gesture.moved && gesture.point ? gesture.point : ball;
            circle(p.x, p.y, engine.diameterFor(ball) / 2, colors[ball.team]);
        }
        if (gesture?.fresh && gesture.point) {
            ctx.globalAlpha = 0.72;
            circle(gesture.point.x, gesture.point.y, engine.diameterFor(gesture.ball) / 2, colors[gesture.ball.team]);
            ctx.globalAlpha = 1;
        }
        if (!playing && !gesture) {
            circle(cue.x, cue.y, engine.radius + 4, '#a7e4c3', true);
            if (!last) {
                ctx.strokeStyle = '#a7e4c3';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(cue.x + 17 * Math.cos(angle), cue.y + 17 * Math.sin(angle));
                ctx.lineTo(cue.x + 48 * Math.cos(angle), cue.y + 48 * Math.sin(angle));
                ctx.stroke();
            }
        }
    }

    function controls() {
        const busy = Boolean(playing);
        for (const button of rack) {
            const team = button.dataset.freePiece;
            if (team === 'jack') button.textContent = pieces.some(b => b.team === 'jack') ? 'Sposta pallino' : '+ Pallino';
            button.disabled = busy || (team !== 'jack' && pieces.filter(b => b.team === team).length >= 4);
            button.setAttribute('aria-pressed', String(armed === team));
        }
        $('free-shoot').disabled = busy || !!armed;
        $('free-power').disabled = busy;
        $('free-repeat').hidden = !last || busy;
        $('controls').querySelector('button').disabled = busy;
        $('free-power-value').value = $('free-power').value + '%';
        draw();
    }

    function invalidate() {
        last = null;
        preview = null;
        say('');
    }

    function pointOf(event) {
        const bounds = table.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width;
        const y = (event.clientY - bounds.top) / bounds.height;
        return portrait() ? { x: y * engine.width, y: (1 - x) * engine.height } :
            { x: x * engine.width, y: y * engine.height };
    }

    function nearest(point) {
        let best = null, gap = Infinity;
        for (const ball of pieces) {
            const distance = engine.distance(ball, point);
            if (distance < gap && distance <= Math.max(engine.diameterFor(ball) / 2, 13 / scale)) {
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
        const team = origin.dataset.freePiece ?? armed;
        const existing = team === 'jack' ? pieces.find(p => p.team === 'jack') : null;
        const ball = team ? existing ?? { team } : nearest(point);
        gesture = { id: event.pointerId, origin, ball, fresh: !!team && !existing, rackTeam: origin.dataset.freePiece,
            placing: Boolean(team), x: event.clientX, y: event.clientY, moved: false };
        origin.setPointerCapture(event.pointerId);
        event.preventDefault();
    }

    function move(event) {
        if (!gesture || event.pointerId !== gesture.id) return;
        const g = gesture;
        g.moved ||= Math.hypot(event.clientX - g.x, event.clientY - g.y) > 3;
        if (!g.moved) return;
        g.point = pointOf(event);
        draw();
    }

    function up(event) {
        if (!gesture || event.pointerId !== gesture.id) return;
        move(event);
        const g = gesture;
        gesture = null;
        const p = pointOf(event);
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
            say('Bianca selezionata. Tocca il bersaglio o il panno per mirare.');
        } else {
            invalidate();
            choosingAim = false;
            const target = g.ball ?? p;
            angle = Math.atan2(target.y - cue.y, target.x - cue.x);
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
    }
    $('free-shoot').addEventListener('click', () => {
        if (playing || armed || gesture) return;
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
    });
    $('free-repeat').addEventListener('click', () => {
        last.order.forEach((ball, i) => Object.assign(ball, last.start[i]));
        invalidate();
        controls();
    });
    $('free-power').addEventListener('input', () => { invalidate(); controls(); });
    for (const id of ['showGhost', 'show-hit']) $(id).addEventListener('change', draw);

    function sizeBoard() {
        table.width = Math.round(engine.width);
        table.height = Math.round(engine.height);
        const container = $('game-container');
        container.style.width = (table.width + 40) + 'px';
        container.style.height = (table.height + 40) + 'px';
        $('watermark').style.top = engine.height * 0.75 + 'px';
        container.querySelectorAll('.diamond').forEach(el => el.remove());
        function diamond(x, y, half) {
            const el = document.createElement('span');
            el.className = 'diamond' + (half ? ' diamond-half' : '');
            el.style.left = x + 'px';
            el.style.top = y + 'px';
            container.append(el);
        }
        for (let i = 0; i <= 8; i++) {
            diamond(15 + i * table.width / 8, 5, i % 2);
            diamond(15 + i * table.width / 8, table.height + 25, i % 2);
        }
        for (let i = 1; i < 4; i++) {
            diamond(5, 15 + i * table.height / 4, i % 2);
            diamond(table.width + 25, 15 + i * table.height / 4, i % 2);
        }
    }
    function resize() {
        if (!visible) return;
        const viewport = $('free-viewport'), w = table.width + 40, h = table.height + 40;
        const displayWidth = portrait() ? h : w, displayHeight = portrait() ? w : h;
        scale = Math.min(1, (viewport.parentElement.clientWidth - 24) / displayWidth,
            Math.max(300, window.innerHeight * 0.72) / displayHeight);
        viewport.style.width = displayWidth * scale + 'px';
        viewport.style.height = displayHeight * scale + 'px';
        const rotation = portrait() ? 'translateX(' + h * scale + 'px) rotate(90deg) ' : '';
        $('game-container').style.transform = rotation + 'scale(' + scale + ')';
        draw();
    }
    $('controls').addEventListener('submit', event => {
        event.preventDefault();
        if (playing) return;
        const updated = makeEngine({ width: +$('tableWidth').value * 4, height: +$('tableLength').value * 4,
            friction: +$('friction').value });
        const layout = pieces.map(p => ({ team: p.team, x: p.x * updated.width / engine.width, y: p.y * updated.height / engine.height }));
        if (!layout.every(p => valid(p, p, layout, updated))) {
            say('Con queste misure alcuni pezzi si sovrappongono o toccano il bordo o il castello. Spostali prima di ridurre il tavolo.');
            return;
        }
        pieces.forEach((p, i) => Object.assign(p, layout[i]));
        engine = updated;
        invalidate();
        sizeBoard();
        resize();
        controls();
    });
    sizeBoard();
    return { resize, setVisible(value) {
        visible = value;
        gesture = null;
        if (playing && !visible) { cancelAnimationFrame(raf); finish(); }
        if (visible) { resize(); controls(); }
    } };
}
