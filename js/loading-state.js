const active = new WeakMap();

export function cancelLoading(target) {
    active.get(target)?.();
}

export function startLoading(target, current, message) {
    cancelLoading(target);
    let indicator;
    const timer = setTimeout(() => {
        if (!target.isConnected || !current() || target.childElementCount) return;
        indicator = document.getElementById('loading-state').content.firstElementChild.cloneNode(true);
        indicator.querySelector('p').textContent = message;
        target.append(indicator);
    }, 180);

    const stop = () => {
        clearTimeout(timer);
        indicator?.remove();
        if (active.get(target) === stop) active.delete(target);
    };
    active.set(target, stop);
    return stop;
}
