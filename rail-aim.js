'use strict';

// Both rail exercises use table coordinates, irrespective of screen orientation.
function bindRailAim(table, { width, height, pointOf, available, pickStart, origin, aim, fire, onHalf = false }) {
    let armed = false, pointer = null, picking = false;
    const rail = p => p.x >= width - 35 && p.x <= width + 40 && p.y >= -12 && p.y <= height + 12;
    const cloth = p => p.x >= 0 && p.x < width - 35 && p.y >= 0 && p.y <= height;
    const startZone = p => rail(p) || (onHalf && cloth(p) && p.x >= width / 2);
    function update(p) {
        const start = origin();
        if (!start) return;
        const dx = start.x - p.x, dy = start.y - p.y;
        aim(Math.max(-88, Math.min(88, Math.atan2(dy, dx) * 180 / Math.PI)),
            Math.min(100, 100 * Math.hypot(dx, dy) / Math.hypot(width, height)));
    }
    function reset() { armed = false; pointer = null; picking = false; }
    table.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0 || !available()) return;
        const p = pointOf(e);
        picking = rail(p) || (!armed && startZone(p));
        if (!picking && !(armed && cloth(p))) return;
        pointer = e.pointerId;
        table.setPointerCapture(pointer);
        if (picking) { pickStart(p.y, p.x); armed = true; }
        else update(p);
    });
    table.addEventListener('pointermove', e => {
        if (!armed || !available() || (pointer !== null && pointer !== e.pointerId)) return;
        const p = pointOf(e);
        if (pointer !== null && picking && startZone(p)) pickStart(p.y, p.x);
        else if (cloth(p)) update(p);
    });
    table.addEventListener('pointerup', e => {
        if (pointer !== e.pointerId) return;
        pointer = null;
        const p = pointOf(e);
        if (!available()) { reset(); return; }
        if (picking && startZone(p)) { pickStart(p.y, p.x); picking = false; return; }
        if (cloth(p)) { update(p); reset(); fire(); }
        else reset();
    });
    table.addEventListener('lostpointercapture', e => { if (pointer === e.pointerId) reset(); });
    return reset;
}
