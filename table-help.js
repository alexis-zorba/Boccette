'use strict';

(() => {
    let active = null;
    function close() {
        if (!active) return;
        document.getElementById(active.getAttribute('aria-describedby')).hidden = true;
        active = null;
    }
    document.querySelectorAll('.table-help').forEach((group, index) => {
        for (const [i, button] of [...group.querySelectorAll('[data-tip]')].entries()) {
            const tip = document.createElement('span');
            tip.id = 'table-tip-' + index + '-' + i;
            tip.className = 'table-tooltip';
            tip.setAttribute('role', 'tooltip');
            tip.hidden = true;
            tip.textContent = button.dataset.tip;
            group.append(tip);
            button.setAttribute('aria-describedby', tip.id);
            function show() {
                close();
                active = button;
                tip.hidden = false;
            }
            button.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') show(); });
            button.addEventListener('focus', show);
            button.addEventListener('click', show);
            button.addEventListener('blur', () => { if (active === button) close(); });
        }
        group.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') close(); });
    });
    document.addEventListener('pointerdown', event => { if (!event.target.closest('.table-help')) close(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
})();
