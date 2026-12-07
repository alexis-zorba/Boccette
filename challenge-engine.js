'use strict';

function createBoccetteEngine(Ball, collide, ballDiameter, restitution, settings = {}) {
    const width = settings.width ?? 1108;
    const height = settings.height ?? 554;
    const radius = ballDiameter / 2;
    const jackDiameter = ballDiameter * 54 / 58; // 54 mm pallino, 58 mm boccette.
    const touchingDistance = radius + jackDiameter / 2;
    const friction = settings.friction ?? 0.965;
    const drag = (1 - friction) * 0.1;
    const precision = 0.01;
    const sides = {
        top: ['y', radius],
        bottom: ['y', height - radius],
        far: ['x', radius]
    };
    const routes = [[], ['top'], ['bottom'], ['far'], ['top', 'far'], ['bottom', 'far'],
        ['top', 'bottom'], ['bottom', 'top'], ['far', 'top'], ['far', 'bottom']];
    const pins = [[0, 0], [24, 0], [-24, 0], [0, 24], [0, -24]]
        .map(([x, y], i) => ({ x: width / 2 + x, y: height / 2 + y, points: i === 0 ? 4 : 2 }));
    const defaults = Object.freeze({ principiante: 3, amatore: 1, professionista: 0.1 });
    const other = team => team === 'white' ? 'red' : 'white';
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const toRadians = degrees => degrees * Math.PI / 180;
    const departureX = long => width - radius - (long - 40) / 80 * (width - 2 * radius);
    const longValue = x => 40 + 80 * (width - radius - x) / (width - 2 * radius);
    const departure = (y, long = 40) => ({ x: departureX(long), y });
    const departureY = value => radius + (height - 2 * radius) * (1 - value / 40);
    const departureValue = y => 40 * (1 - (y - radius) / (height - 2 * radius));
    const speed = power => 0.85 + power * 0.07;
    const powerFor = velocity => Math.max(0, Math.min(100, (velocity - 0.85) / 0.07));
    const diameterFor = item => item.team === 'jack' ? jackDiameter : ballDiameter;

    function canLaunch(objects, y, long = 40) {
        const start = departure(y, long);
        return long >= 40 && long <= 80 && y >= radius - 1e-8 && y <= height - radius + 1e-8 &&
            pins.every(pin => distance(pin, start) > radius + 3) &&
            objects.every(item => distance(item, start) > radius + diameterFor(item) / 2 + 1);
    }

    function perturb(angle, degrees, random = Math.random) {
        const error = (random() * 2 - 1) * degrees;
        return { angle: angle + toRadians(error), error };
    }

    function normalizeRanges(ranges) {
        return Object.fromEntries(Object.entries(defaults).map(([name, value]) => {
            const candidate = ranges?.[name];
            return [name, Number.isFinite(candidate) && candidate >= 0 && candidate <= 180 ? candidate : value];
        }));
    }

    function run(objects, action, team, capture = false) {
        const launched = { ...(action.start ?? departure(action.y, action.long)), team };
        const state = [...objects, launched].map(item => (
            Object.assign(new Ball(item.x, item.y, diameterFor(item), item.team), { team: item.team })
        ));
        const cue = state[state.length - 1];
        const jack = state.find(ball => ball.team === 'jack');
        const contacts = new Map();
        const fallen = new Map();
        const bounces = [];
        const frames = [];
        const snapshot = () => state.map(({ x, y, team }) => ({ x, y, team }));
        if (capture) frames.push({ objects: snapshot(), fallen: [] });
        const track = capture ? [{ x: cue.x, y: cue.y }] : [];
        const push = action.launchSpeed ?? speed(action.power);
        cue.applyForce(Math.cos(action.angle) * push, Math.sin(action.angle) * push);
        let missedJack = jack ? distance(cue, jack) : Infinity;
        let crossedHalf = false;
        const moments = {};

        const freeShot = Boolean(action.start);
        const stepLimit = freeShot ? Math.max(4000, Math.ceil(push / drag) * 2) : 4000;
        for (let step = 0; step < stepLimit; step++) {
            const { vx, vy } = cue;
            let railEvent = false;
            for (const ball of state) {
                if (!ball.vx && !ball.vy) continue;
                const oldX = ball.vx, oldY = ball.vy;
                ball.update(width, height, friction);
                if (freeShot && (oldX * ball.vx < 0 || oldY * ball.vy < 0)) railEvent = true;
            }
            if (vx * cue.vx < 0 || vy * cue.vy < 0) {
                bounces.push({ x: cue.x, y: cue.y, rail: vy * cue.vy < 0 ? (vy > 0 ? 'bottom' : 'top') : (vx < 0 ? 'far' : 'start') });
            }
            for (let i = 0; i < state.length - 1; i++) {
                const first = state[i];
                for (let j = i + 1; j < state.length; j++) {
                    const second = state[j];
                    const gap = first.radius + second.radius;
                    if ((second.x - first.x) ** 2 + (second.y - first.y) ** 2 >= gap ** 2) continue;
                    if (second === cue && !contacts.has(i)) contacts.set(i, { index: i, team: first.team, rails: bounces.length });
                    collide(first, second);
                }
            }
            for (const [index, ball] of state.entries()) {
                if (Math.abs(ball.vx) + Math.abs(ball.vy) <= precision) continue;
                pins.forEach((pin, i) => {
                    if (!fallen.has(i) && (pin.x - ball.x) ** 2 + (pin.y - ball.y) ** 2 < (ball.radius + 3) ** 2) {
                        fallen.set(i, { owner: ball.team === team ? other(team) : team, index });
                    }
                });
            }
            if (cue.x + radius < width / 2) crossedHalf = true;
            if (jack) missedJack = Math.min(missedJack, distance(cue, jack));
            const firstRail = capture && bounces.length && moments.rail === undefined;
            const firstContact = capture && contacts.size && moments.contact === undefined;
            if (capture && (step % (freeShot ? 5 : 20) === 0 || railEvent || firstRail || firstContact)) {
                if (firstRail) moments.rail = frames.length;
                if (firstContact) moments.contact = frames.length;
                frames.push({ objects: snapshot(), fallen: [...fallen.keys()] });
                track.push({ x: cue.x, y: cue.y });
            }
            if (state.every(ball => !ball.vx && !ball.vy)) break;
        }

        const points = { white: 0, red: 0 };
        for (const [index, { owner }] of fallen) points[owner] += fallen.size === 1 && index === 0 ? 5 : pins[index].points;
        const final = snapshot();
        if (capture) frames.push({ objects: final, fallen: [...fallen.keys()] });
        track.push({ x: cue.x, y: cue.y });
        const trial = { objects: final, points, frames, track, bounces, contacts: [...contacts.values()], missedJack, moments, crossedHalf,
            pinHits: [...fallen].map(([pin, hit]) => ({ pin, ...hit })) };
        if (jack && !freeShot) trial.foul = openingFoul(objects, trial);
        return trial;
    }

    function lowLongRail(rail, x) {
        return (rail === 'top' || rail === 'bottom') && x > width / 2;
    }

    function openingFoul(objects, trial) {
        const first = trial.contacts[0];
        const rails = first ? trial.bounces.slice(0, first.rails) : trial.bounces;
        if (rails.length && lowLongRail(rails[0].rail, rails[0].x)) {
            return 'La prima battuta è sulla lunga nella metà di partenza. Mira oltre la mezzeria.';
        }
        const viaFar = rails.some(hit => hit.rail === 'far');
        const target = first ? objects[first.index] : objects.find(ball => ball.team === 'jack');
        const across = target.x + diameterFor(target) / 2 < width / 2;
        if (!first && !trial.crossedHalf) return 'La battente si è fermata prima di superare completamente la mezzeria.';
        if (across || viaFar) return null;
        return first ? 'Primo contatto con una biglia non interamente oltre la mezzeria.' :
            'Con il pallino nella metà di partenza, passa dalla corta opposta o appoggiati a una biglia bocciabile.';
    }

    function matchShot(objects, action, team, capture = false) {
        const trial = run(objects, action, team, capture);
        if (!trial.foul) return trial;
        trial.points[other(team)] += trial.points[team];
        trial.points[team] = 0;
        trial.objects = objects.map(ball => ({ ...ball }));
        return trial;
    }

    function nearJack(objects, team) {
        const jack = objects.find(ball => ball.team === 'jack');
        return objects.filter(item => item.team === team).map(item => distance(item, jack)).sort((a, b) => a - b);
    }

    function measure(objects) {
        const white = nearJack(objects, 'white');
        const red = nearJack(objects, 'red');
        const bestWhite = white[0] ?? Infinity;
        const bestRed = red[0] ?? Infinity;
        const scores = [0, 2, 3, 5, 8];
        return bestWhite < bestRed
            ? { white: scores[Math.min(4, white.filter(gap => gap + 0.01 < bestRed).length)], red: 0 }
            : { red: scores[Math.min(4, red.filter(gap => gap + 0.01 < bestWhite).length)], white: 0 };
    }

    function nextTeam(objects, remaining, justPlayed, foul = false, turns = 'distance') {
        if (!remaining[justPlayed]) return remaining[other(justPlayed)] ? other(justPlayed) : null;
        if (turns === 'alternate' && remaining[other(justPlayed)]) return other(justPlayed);
        if (foul) return justPlayed;
        if (!remaining[other(justPlayed)]) return justPlayed;
        if (!objects.some(item => item.team === other(justPlayed))) return other(justPlayed);
        return nearJack(objects, justPlayed)[0] + 0.01 < nearJack(objects, other(justPlayed))[0]
            ? other(justPlayed) : justPlayed;
    }

    function aimThrough(start, target, route) {
        const image = { ...target };
        for (const rail of [...route].reverse()) {
            const [axis, edge] = sides[rail];
            image[axis] = edge + (edge - image[axis]) / restitution;
        }
        return Math.atan2(image.y - start.y, image.x - start.x);
    }

    function* matchTrials(objects, team, reply) {
        const jack = objects.find(item => item.team === 'jack');
        const scoringTargets = objects.filter(item => item.team !== team).map(item => {
            const dx = item.x - pins[0].x;
            const dy = item.y - pins[0].y;
            const gap = Math.hypot(dx, dy) || 1;
            const clearance = radius + diameterFor(item) / 2;
            return { x: item.x + dx / gap * clearance, y: item.y + dy / gap * clearance };
        });
        const targets = [jack, ...scoringTargets];
        const starts = reply ? [5, 20, 35] : [5, 12.5, 20, 27.5, 35];
        starts.push(Math.round(departureValue(jack.y) * 2) / 2);
        const origins = [];
        for (const value of new Set(starts)) {
            const y = departureY(value);
            for (const long of [40, 60, 75]) {
                if (canLaunch(objects, y, long)) origins.push({ y, long });
            }
        }
        const paths = reply ? routes.slice(0, 4) : routes;
        for (const { y, long } of origins) {
            const start = departure(y, long);
            for (const target of targets) {
                for (const route of paths) {
                    const angle = aimThrough(start, target, route);
                    if (Math.cos(angle) >= -0.035) continue;
                    const flight = distance(start, target) + (route.length ? 300 + 420 * (route.length - 1) : 0);
                    const base = Math.sqrt(2 * drag * flight) * (1 + 0.20 * route.length);
                    const speeds = reply ? [base - 0.22, base, base + 1.1] : [base - 0.22, base, base + 0.4, base + 1.1];
                    for (const velocity of speeds) {
                        const action = { y, long, angle, power: powerFor(velocity), rails: route.length };
                        yield { action, trial: matchShot(objects, action, team) };
                    }
                }
            }
        }
    }

    function net(points, team) {
        return points[team] - points[other(team)];
    }

    function positionValue(objects, team, handOver) {
        const approach = net(measure(objects), team);
        if (handOver) return approach;
        const nearest = color => Math.min(250, nearJack(objects, color)[0] ?? Infinity);
        return 0.65 * approach + (nearest(other(team)) - nearest(team)) / 500;
    }

    function keepAlternative(group, choice) {
        // Preserve distinct leaves for the reply search, including quiet approaches.
        const similar = group.findIndex(prior => prior.trial.objects.every((ball, i) =>
            distance(ball, choice.trial.objects[i]) < radius * 2));
        if (similar >= 0) {
            if (group[similar].score >= choice.score) return;
            group.splice(similar, 1);
        }
        group.push(choice);
        group.sort((a, b) => b.score - a.score);
        if (group.length > 3) group.pop();
    }

    function scoreMatchShot(before, trial, goal, last) {
        const points = { white: before.white + trial.points.white, red: before.red + trial.points.red };
        let winner = null, approach = null;
        if (points.white >= goal && points.red >= goal) {
            // When both cross in one shot, use the order in which the pins fell.
            const running = { ...before };
            for (const hit of trial.pinHits) {
                running[hit.owner] += pins[hit.pin].points;
                if (running[hit.owner] >= goal) { winner = hit.owner; break; }
            }
        }
        winner ??= ['white', 'red'].find(color => points[color] >= goal);
        if (!winner && last) {
            approach = measure(trial.objects);
            for (const color of ['white', 'red']) points[color] += approach[color];
            winner = ['white', 'red'].find(color => points[color] >= goal);
        }
        return { points, approach, winner };
    }

    function* matchPlan(objects, team, remaining, before = { white: 0, red: 0 }, goal = Infinity, turns = 'distance') {
        const stock = { ...remaining, [team]: remaining[team] - 1 };
        const left = stock.white + stock.red;
        const attacks = [], approaches = [];
        let best = null;
        for (const { action, trial } of matchTrials(objects, team, false)) {
            if (trial.foul) { yield; continue; }
            const pinsWon = net(trial.points, team);
            const result = scoreMatchShot(before, trial, goal, !left);
            if (result.winner === team) return action;
            const score = result.winner ? -1000 : pinsWon + positionValue(trial.objects, team, !left);
            const choice = { action, trial, pinsWon, score, result };
            if (!best || score > best.score) best = choice;
            if (left && !result.winner) keepAlternative(pinsWon > 0 ? attacks : approaches, choice);
            yield;
        }
        if (!left || !best) return best?.action;

        let selected = best, bestValue = -Infinity;
        for (const choice of [...attacks, ...approaches]) {
            const next = nextTeam(choice.trial.objects, stock, team, false, turns);
            let bestReply = -Infinity;
            for (const { trial } of matchTrials(choice.trial.objects, next, true)) {
                if (trial.foul) { yield; continue; }
                const reply = scoreMatchShot(choice.result.points, trial, goal, left === 1);
                const value = reply.winner ? (reply.winner === next ? 1000 : -1000) : net(trial.points, next) + positionValue(trial.objects, next, left === 1);
                bestReply = Math.max(bestReply, value);
                yield;
            }
            const value = Number.isFinite(bestReply) ?
                choice.pinsWon + (next === team ? bestReply : -bestReply) : choice.score;
            if (value > bestValue || (value === bestValue && choice.score > selected.score)) {
                selected = choice;
                bestValue = value;
            }
        }
        return selected.action;
    }

    function plan(objects, team, goal = 'match') {
        let search;
        if (goal !== 'match' && team === 'white') {
            const target = (goal === 'pins' && objects.find(item => item.team === other(team))) ||
                objects.find(item => item.team === 'jack');
            search = practiceShots(objects, goal, objects.indexOf(target));
        } else {
            const stock = color => 4 - objects.filter(item => item.team === color).length;
            search = matchPlan(objects, team, { white: stock('white'), red: stock('red') });
        }
        let step;
        do { step = search.next(); } while (!step.done);
        return goal !== 'match' && team === 'white' ? step.value?.action : step.value;
    }

    function practiceResult(trial, goal, targetIndex) {
        const jack = trial.objects.find(ball => ball.team === 'jack');
        const gap = distance(trial.objects.at(-1), jack);
        const rival = nearJack(trial.objects, 'red')[0] ?? Infinity;
        const accosto = measure(trial.objects);
        const point = gap + 0.01 < rival && (Number.isFinite(rival) || gap <= 40);
        const first = trial.contacts[0];
        const firstRail = trial.bounces[0]?.rail;
        let achieved = point;
        if (goal === 'straight') achieved &&= gap <= 40 && !trial.bounces.length;
        if (goal === 'contact') achieved &&= first?.team === 'jack';
        if (goal === 'bank') achieved &&= first?.team === 'jack' && first.rails === 1 && ['top', 'bottom'].includes(firstRail);
        if (goal === 'short') achieved &&= first?.team === 'jack' && first.rails === 1 && firstRail === 'far';
        if (goal === 'double') achieved &&= first?.team === 'jack' && first.rails === 2;
        if (goal === 'pins') achieved = first?.index === targetIndex &&
            trial.pinHits.some(hit => hit.index === targetIndex) && trial.points.white > 0;
        return { achieved: achieved && !trial.foul && trial.points.red === 0, accosto, gap, rival };
    }

    // Trace backwards through the cushions. The impact splits the normal distances
    // in the ratio d_in : d_out / restitution. Work is expressed as stopping distance.
    function flight(start, target, route, r = radius) {
        const images = [{ ...target }];
        const edges = { top: ['y', r], bottom: ['y', height - r], far: ['x', r], start: ['x', width - r] };
        for (const rail of [...route].reverse()) {
            const [axis, edge] = edges[rail];
            const image = { ...images[0] };
            image[axis] = edge + (edge - image[axis]) / restitution;
            images.unshift(image);
        }
        let position = start, loss = 1, work = 0;
        const points = [start];
        for (const [i, rail] of route.entries()) {
            const image = images[i];
            const [axis, edge] = edges[rail];
            const fraction = (edge - position[axis]) / (image[axis] - position[axis]);
            if (!(fraction > 0 && fraction < 1)) return null;
            const hit = { x: position.x + fraction * (image.x - position.x), y: position.y + fraction * (image.y - position.y) };
            if (hit.x < r - 0.001 || hit.x > width - r + 0.001 || hit.y < r - 0.001 || hit.y > height - r + 0.001) return null;
            const length = distance(position, hit);
            work += length / loss;
            loss *= 1 - (1 - restitution ** 2) * ((hit[axis] - position[axis]) / length) ** 2;
            points.push(hit);
            position = hit;
        }
        work += distance(position, target) / loss;
        points.push(target);
        return { points, work, loss };
    }

    function blocked(points, obstacles) {
        return points.slice(1).some((end, i) => {
            const start = points[i];
            const dx = end.x - start.x, dy = end.y - start.y;
            const length2 = dx * dx + dy * dy || 1;
            return obstacles.some(item => {
                const t = Math.max(0, Math.min(1, ((item.x - start.x) * dx + (item.y - start.y) * dy) / length2));
                return Math.hypot(start.x + dx * t - item.x, start.y + dy * t - item.y) < radius + item.r;
            });
        });
    }

    // Yield between batches so editing, changing exercises and cancelling stay responsive.
    function* practiceShots(objects, goal, targetIndex, long = 40) {
        const jack = objects.find(ball => ball.team === 'jack');
        const scoring = goal === 'pins';
        const target = scoring ? objects[targetIndex] : jack;
        if (!target || (target.team !== 'red' && target.team !== 'jack')) return;
        const options = [];
        if (scoring) {
            const corners = [['top', 'far'], ['far', 'top'], ['bottom', 'far'], ['far', 'bottom'],
                ['top', 'start'], ['start', 'top'], ['bottom', 'start'], ['start', 'bottom']];
            for (const route of [[], ['far'], ['top'], ['bottom'], ['start'], ...corners]) {
                for (const pin of pins) {
                    const path = flight(target, pin, route, diameterFor(target) / 2);
                    if (!path) continue;
                    const next = path.points[1], length = distance(target, next);
                    if (length < 0.01) continue;
                    const nx = (next.x - target.x) / length, ny = (next.y - target.y) / length;
                    const gap = radius + diameterFor(target) / 2;
                    options.push({ aim: { x: target.x - nx * gap, y: target.y - ny * gap }, nx, ny,
                        work: path.work, banks: route.length });
                }
            }
        } else {
            options.push({ aim: jack });
            if (goal === 'approach' || goal === 'straight') {
                for (let i = 0; i < 12; i++) {
                    const a = i * Math.PI / 6;
                    options.push({ aim: { x: jack.x + (touchingDistance + 3) * Math.cos(a),
                        y: jack.y + (touchingDistance + 3) * Math.sin(a) } });
                }
            }
        }
        const paths = { straight: [[]], bank: routes.slice(1, 3), short: [routes[3]], double: routes.slice(4) }[goal] ?? routes;
        const obstacles = objects.filter(item => item !== target).map(item => ({ ...item, r: diameterFor(item) / 2 }));
        obstacles.push(...pins.map(pin => ({ ...pin, r: 3 })));
        const candidates = [];
        for (const opt of options) {
            const aim = opt.aim;
            // The cue centre can touch a ball against the cushion even when its centre is out of reach.
            if (scoring && (aim.x < radius || aim.y < radius || aim.x > width - radius || aim.y > height - radius)) continue;
            const starts = [departureValue(target.y)];
            if (scoring && Math.abs(opt.nx) > 0.01) starts.push(departureValue(aim.y + (departureX(long) - aim.x) * opt.ny / opt.nx));
            for (let value = 0; value <= 40; value += 2.5) starts.push(value);
            for (const position of new Set(starts.map(n => Math.max(0, Math.min(40, Math.round(n * 2) / 2))))) {
                const y = departureY(position), start = departure(y, long);
                if (!canLaunch(objects, y, long)) continue;
                for (const route of paths) {
                    const path = flight(start, aim, route);
                    if (!path) continue;
                    const next = path.points[1], prev = path.points.at(-2);
                    if (lowLongRail(route[0], next.x)) continue;
                    const degrees = Math.round(Math.atan2(next.y - y, start.x - next.x) * 1800 / Math.PI) / 10;
                    if (Math.abs(degrees) > 88) continue;
                    let work = path.work;
                    if (scoring) {
                        const dot = ((aim.x - prev.x) * opt.nx + (aim.y - prev.y) * opt.ny) / distance(aim, prev);
                        if (!(dot > 0.08)) continue;
                        work += opt.work / (path.loss * (0.9 * dot) ** 2);
                    }
                    const velocity = Math.sqrt(2 * drag * work);
                    if (velocity > speed(100) * 1.15) continue;
                    const cost = work + (blocked(path.points, obstacles) ? 12000 : 0) + (route.length + (opt.banks || 0)) * 300;
                    candidates.push({ y, degrees, position, velocity, cost });
                }
            }
            yield;
        }
        candidates.sort((a, b) => a.cost - b.cost);
        const tried = new Set();
        let best = null, firstWin = 0;
        const variations = scoring ? [[0, 0.25], [0, 0.8], [-0.2, 0.6], [0.2, 0.6], [-0.4, 1], [0.4, 1]] :
            [[0, 0], [0, 0.10], [0, -0.07], [0, 0.22], [-0.2, 0.1], [0.2, 0.1]];
        for (const [offset, extra] of variations) {
            for (const c of candidates) {
                const degrees = Math.round((c.degrees + offset) * 10) / 10;
                if (Math.abs(degrees) > 88) continue;
                const power = Math.round(powerFor(c.velocity + extra) * 2) / 2;
                const key = [c.position, degrees, power].join('/');
                if (tried.has(key)) continue;
                tried.add(key);
                const action = { y: c.y, long, angle: Math.PI - degrees * Math.PI / 180, power };
                const trial = run(objects, action, 'white');
                const result = practiceResult(trial, goal, targetIndex);
                if (result.achieved) {
                    if (!best) firstWin = tried.size;
                    const score = scoring ? trial.points.white : -result.gap;
                    if (!best || score > best.score) best = { action, inputs: [c.position, degrees, power], score };
                    if (scoring ? score === 12 : result.gap <= touchingDistance + 0.1) return best;
                }
                if ((best && tried.size >= firstWin + 80) || tried.size >= 3000) return best;
                if (tried.size % 4 === 0) yield;
            }
        }
        return best;
    }

    return { width, height, radius, diameterFor, departureX, longValue, matchShot, scoreMatchShot, pins, defaults, distance, departure, departureY, departureValue, other,
        canLaunch, perturb, normalizeRanges, run, nextTeam, measure, plan, matchPlan, practiceShots, practiceResult };
}

if (typeof module !== 'undefined') module.exports = createBoccetteEngine;
