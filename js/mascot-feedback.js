const motion = matchMedia('(prefers-reduced-motion: reduce)');
const notice = document.getElementById('mascot-notice');
const packing = notice.querySelector('.mascot-packing');
const thumbnail = notice.querySelector('.packing-product');
const artwork = notice.querySelector('.mascot-surprise');
const message = notice.querySelector('.mascot-message');
const note = notice.querySelector('.mascot-note');
const dismiss = notice.querySelector('button');

const milestoneArt = '/images/illustrations/large-cart.png';
const milestoneMessage = "We're going to need another bag.";
const milestones = new Set();

let revision = 0;
let noticeTimer;
let badgeTimer;
let pulsingBadge;
let sourceFocus;
let inlineStatus;
let dialogClose;
let logoClicks = [];

export function mascotViewRevision() {
    return revision;
}

function clearDialogHost() {
    dialogClose?.abort();
    dialogClose = null;
    inlineStatus?.classList.remove('visually-hidden');
    inlineStatus = null;
    if (notice.parentElement !== document.body) document.body.append(notice);
}

export function dismissMascotNotice() {
    clearTimeout(noticeTimer);
    notice.hidden = true;
    notice.classList.remove('is-packing');
    notice.removeAttribute('data-milestone');
    clearDialogHost();
    sourceFocus = null;
}

function stopBadge() {
    clearTimeout(badgeTimer);
    pulsingBadge?.classList.remove('is-pulsing');
    pulsingBadge = null;
}

export function resetMascotFeedback(resetLogo = false) {
    revision++;
    dismissMascotNotice();
    stopBadge();
    if (resetLogo) logoClicks = [];
}

dismiss.addEventListener('click', () => {
    const restore = document.activeElement === dismiss;
    const previousFocus = sourceFocus;
    dismissMascotNotice();
    if (restore)
        (previousFocus?.isConnected ? previousFocus : document.getElementById('main')).focus({
            preventScroll: true,
        });
});

function showNotice({ text, productPhoto, image, extra, milestone = false, dialog, duration }) {
    clearTimeout(noticeTimer);
    document.querySelector('#errors .alert-success')?.remove();
    if (notice.hidden || !notice.contains(document.activeElement)) sourceFocus = document.activeElement;
    if (dialog?.open && dialog.isConnected) {
        const host = dialog.querySelector('.detail-copy');
        if (host && notice.parentElement !== host) {
            clearDialogHost();
            inlineStatus = host.querySelector('.purchase-status');
            inlineStatus?.classList.add('visually-hidden');
            dialogClose = new AbortController();
            dialog.addEventListener('close', dismissMascotNotice, { once: true, signal: dialogClose.signal });
            host.append(notice);
        }
    } else {
        clearDialogHost();
    }
    if (inlineStatus) message.removeAttribute('role');
    else message.setAttribute('role', 'status');

    const animate = Boolean(productPhoto) && !motion.matches;
    packing.hidden = !animate;
    if (animate) thumbnail.src = productPhoto;
    artwork.hidden = !image;
    if (image) artwork.src = image;
    note.hidden = !extra;
    note.textContent = extra ?? '';
    notice.hidden = false;
    message.textContent = text;
    notice.toggleAttribute('data-milestone', milestone);
    notice.classList.remove('is-packing');
    if (animate) {
        // Restart one timeline when another confirmed addition arrives.
        notice.getBoundingClientRect();
        notice.classList.add('is-packing');
    }
    noticeTimer = setTimeout(dismissMascotNotice, duration);
}

function firstMilestone(username) {
    const key = 'black-cat-market:large-cart:' + username;
    if (milestones.has(key)) return false;
    milestones.add(key);
    try {
        if (sessionStorage.getItem(key)) return false;
        sessionStorage.setItem(key, '1');
    } catch {
        // The in-memory guard still covers this page when storage is unavailable.
    }
    return true;
}

export function showCartFeedback({ before, after, username, product, photo, dialog }) {
    if (before != null && after > before && !motion.matches) {
        stopBadge();
        pulsingBadge = document.getElementById('cart-items');
        if (pulsingBadge) {
            pulsingBadge.getBoundingClientRect();
            pulsingBadge.classList.add('is-pulsing');
            badgeTimer = setTimeout(stopBadge, 650);
        }
    }
    const crossed = before != null && before < 10 && after >= 10 && firstMilestone(username);
    if (product) {
        const milestone = crossed || (!notice.hidden && notice.hasAttribute('data-milestone'));
        showNotice({
            text: 'Merlin packed your ' + product.name + '!',
            productPhoto: photo,
            image: milestone ? milestoneArt : undefined,
            extra: milestone ? milestoneMessage : undefined,
            milestone,
            dialog,
            duration: 1900,
        });
    } else if (crossed) {
        showNotice({ text: milestoneMessage, image: milestoneArt, milestone: true, duration: 2600 });
    }
}

export function activateBrandMascot() {
    const now = performance.now();
    logoClicks = logoClicks.filter(time => now - time < 4500);
    logoClicks.push(now);
    if (logoClicks.length < 5) return;
    logoClicks = [];
    showNotice({
        text: 'Panzer found a secret spot.',
        image: '/images/mascots/panzer-idle.png',
        duration: 3600,
    });
}

export function celebrateOrder(artwork) {
    if (motion.matches || !artwork) return;
    const layer = document.createElement('div');
    layer.className = 'paw-celebration';
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 8; i++) layer.append(document.createElement('span'));
    const finish = event => {
        if (event.target === layer) layer.remove();
    };
    layer.addEventListener('animationend', finish);
    layer.addEventListener('animationcancel', finish);
    artwork.append(layer);
}
