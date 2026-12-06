'use strict';

function createBoccetteEngine(Ball, collide, ballDiameter, restitution) {
    const width = 1108;
    const height = 554;
    const radius = ballDiameter / 2;
    const friction = 0.965;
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
    const defaults = Object.freeze({ principiante: 5, amatore: 3, professionista: 1 });
    const other = team => team === 'white' ? 'red' : 'white';
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const toRadians = degrees => degrees * Math.PI / 180;
    const departure = y => ({ x: width - radius, y });
    const departureY = value => radius + (height - 2 * radius) * (1 - value / 40);
    const departureValue = y => 40 * (1 - (y - radius) / (height - 2 * radius));
    const speed = power => 0.85 + power * 0.07;
    const powerFor = velocity => Math.max(0, Math.min(100, (velocity - 0.85) / 0.07));
    const diameterFor = item => item.team === 'jack' ? 13 : ballDiameter;

    function canLaunch(objects, y) {
        return objects.every(item => distance(item, departure(y)) > radius + diameterFor(item) / 2 + 1);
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
        const launched = { ...departure(action.y), team };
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
        const track = capture ? [{ x: cue.x, y: cue.y }] : [];
        const push = speed(action.power);
        cue.applyForce(Math.cos(action.angle) * push, Math.sin(action.angle) * push);
        let missedJack = distance(cue, jack);

        for (let step = 0; step < 4000; step++) {
            const { vx, vy } = cue;
            for (const ball of state) ball.update(width, height, friction);
            if (vx * cue.vx < 0 || vy * cue.vy < 0) {
                bounces.push({ x: cue.x, y: cue.y, rail: vy * cue.vy < 0 ? (vy > 0 ? 'bottom' : 'top') : (vx < 0 ? 'far' : 'start') });
            }
            for (let i = 0; i < state.length - 1; i++) {
                const first = state[i];
                for (let j = i + 1; j < state.length; j++) {
                    const second = state[j];
                    const gap = first.radius + second.radius;
                    if ((second.x - first.x) ** 2 + (second.y - first.y) ** 2 >= gap ** 2) continue;
                    if (second === cue && !contacts.has(i)) contacts.set(i, { team: first.team, rails: bounces.length });
                    collide(first, second);
                }
            }
            for (const ball of state) {
                if (Math.abs(ball.vx) + Math.abs(ball.vy) <= precision) continue;
                pins.forEach((pin, i) => {
                    if (!fallen.has(i) && (pin.x - ball.x) ** 2 + (pin.y - ball.y) ** 2 < (ball.radius + 3) ** 2) {
                        fallen.set(i, ball.team === team ? other(team) : team);
                    }
                });
            }
            missedJack = Math.min(missedJack, distance(cue, jack));
            if (capture && step % 20 === 0) {
                frames.push({ objects: snapshot(), fallen: [...fallen.keys()] });
                track.push({ x: cue.x, y: cue.y });
            }
            if (state.every(ball => !ball.vx && !ball.vy)) break;
        }

        const points = { white: 0, red: 0 };
        for (const [index, owner] of fallen) points[owner] += fallen.size === 1 && index === 0 ? 5 : pins[index].points;
        const final = snapshot();
        if (capture) frames.push({ objects: final, fallen: [...fallen.keys()] });
        track.push({ x: cue.x, y: cue.y });
        return { objects: final, points, frames, track, bounces, contacts: [...contacts.values()], missedJack };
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
        const scores = [0, 2, 4, 6, 10];
        return bestWhite < bestRed
            ? { white: scores[Math.min(4, white.filter(gap => gap + 0.01 < bestRed).length)], red: 0 }
            : { red: scores[Math.min(4, red.filter(gap => gap + 0.01 < bestWhite).length)], white: 0 };
    }

    function nextTeam(objects, remaining, justPlayed) {
        if (!remaining[justPlayed]) return remaining[other(justPlayed)] ? other(justPlayed) : null;
        if (!remaining[other(justPlayed)]) return justPlayed;
        if (!objects.some(item => item.team === other(justPlayed))) return other(justPlayed);
        return nearJack(objects, justPlayed)[0] <= nearJack(objects, other(justPlayed))[0] + 0.01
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

    function plan(objects, team, goal = 'match') {
        const jack = objects.find(item => item.team === 'jack');
        const enemies = objects.filter(item => item.team === other(team));
        const scoringTargets = [jack, ...enemies].map(item => {
            const dx = item.x - pins[0].x;
            const dy = item.y - pins[0].y;
            const gap = Math.hypot(dx, dy) || 1;
            const clearance = radius + diameterFor(item) / 2;
            return { x: item.x + dx / gap * clearance, y: item.y + dy / gap * clearance };
        });
        const targets = goal === 'pins' ? scoringTargets : goal === 'match' ?
            [jack, ...scoringTargets.slice(0, 2)] : [jack];
        const starts = [5, 12.5, 20, 27.5, 35, Math.round(departureValue(jack.y) * 2) / 2];
        const ys = [...new Set(starts)].map(departureY);
        let best = null;
        const paths = goal === 'straight' ? [routes[0]] : goal === 'bank' ? routes.slice(1, 3) :
            goal === 'short' ? [routes[3]] : goal === 'double' ? routes.slice(4) : routes;
        for (const y of ys) {
            if (!canLaunch(objects, y)) continue;
            const start = departure(y);
            for (const target of targets) {
                for (const route of paths) {
                    const angle = aimThrough(start, target, route);
                    if (Math.cos(angle) >= -0.035) continue;
                    const flight = distance(start, target) + (route.length ? 300 + 420 * (route.length - 1) : 0);
                    const base = Math.sqrt(2 * drag * flight) * (1 + 0.20 * route.length);
                    const speeds = goal === 'pins' ? [base + 0.7, base + 1.5, base + 2.4] :
                        [base - 0.22, base, base + 0.4, base + 1.1];
                    for (const velocity of speeds) {
                        const action = { y, angle, power: powerFor(velocity), rails: route.length };
                        const trial = run(objects, action, team);
                        const jackHit = trial.contacts[0]?.team === 'jack' ? trial.contacts[0] : null;
                        const difference = trial.points[team] - trial.points[other(team)];
                        const cueGap = distance(trial.objects.at(-1), trial.objects.find(item => item.team === 'jack'));
                        let score = difference * 65 - cueGap * 0.135;
                        if (goal === 'match') {
                            const ranks = measure(trial.objects);
                            score += (ranks[team] - ranks[other(team)]) * 20;
                        }
                        if (goal === 'straight') score = -cueGap - trial.points[other(team)] * 90 - trial.bounces.length * 140;
                        if (goal === 'approach') score = -cueGap - trial.points[other(team)] * 90;
                        if (goal === 'contact') score = (jackHit ? 600 : 0) - trial.missedJack - trial.points[other(team)] * 65;
                        if (goal === 'pins') score = difference * 100 - trial.missedJack * 0.04;
                        if (goal === 'bank' || goal === 'short' || goal === 'double') {
                            const followsRoute = route.every((rail, index) => trial.bounces[index]?.rail === rail);
                            score = (jackHit?.rails === route.length && followsRoute ? 600 : 0) -
                                trial.missedJack - trial.points[other(team)] * 65;
                        }
                        if (!best || score > best.score) best = { action, score };
                    }
                }
            }
        }
        return best?.action;
    }

    return { width, height, radius, pins, defaults, distance, departure, departureY, departureValue, other,
        canLaunch, perturb, normalizeRanges, run, nextTeam, measure, plan };
}

if (typeof module !== 'undefined') module.exports = createBoccetteEngine;
