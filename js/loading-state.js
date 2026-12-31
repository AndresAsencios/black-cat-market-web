export function startLoading(target, current, message) {
    let indicator;
    const timer = setTimeout(() => {
        if (!target.isConnected || !current() || target.childElementCount) return;
        indicator = document.getElementById('loading-state').content.firstElementChild.cloneNode(true);
        indicator.querySelector('p').textContent = message;
        target.append(indicator);
    }, 180);

    return () => {
        clearTimeout(timer);
        indicator?.remove();
    };
}
