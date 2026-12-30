const notificationTypes = {
    success: {
        title: 'Thành công',
        icon: 'fa-circle-check',
        iconClass: 'bg-emerald-50 text-emerald-600',
        borderClass: 'border-l-emerald-500'
    },
    error: {
        title: 'Có lỗi xảy ra',
        icon: 'fa-circle-exclamation',
        iconClass: 'bg-rose-50 text-rose-600',
        borderClass: 'border-l-rose-500'
    },
    warning: {
        title: 'Lưu ý',
        icon: 'fa-triangle-exclamation',
        iconClass: 'bg-amber-50 text-amber-600',
        borderClass: 'border-l-amber-500'
    },
    info: {
        title: 'Thông báo',
        icon: 'fa-circle-info',
        iconClass: 'bg-sky-50 text-sky-600',
        borderClass: 'border-l-sky-500'
    }
};

function getNotificationContainer() {
    let container = document.getElementById('notification-container');
    if (container) return container;

    container = document.createElement('div');
    container.id = 'notification-container';
    const main = document.querySelector('main');
    container.className = main
        ? 'mb-4 flex flex-col gap-3'
        : 'mx-auto my-3 flex w-[calc(100%-2rem)] max-w-lg flex-col gap-3';
    container.setAttribute('role', 'region');
    container.setAttribute('aria-label', 'Thông báo');
    container.setAttribute('aria-live', 'polite');
    if (main) main.prepend(container);
    else document.body.prepend(container);
    return container;
}

function showNotification(message, type = 'info', duration = 4500) {
    if (!message) return;

    const config = notificationTypes[type] || notificationTypes.info;
    const container = getNotificationContainer();
    const toast = document.createElement('div');
    toast.className = `pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 border-l-4 ${config.borderClass} bg-white p-4 shadow-xl shadow-slate-900/10 transition duration-200 opacity-0 translate-y-2`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const iconWrapper = document.createElement('span');
    iconWrapper.className = `flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${config.iconClass}`;
    const icon = document.createElement('i');
    icon.className = `fa-solid ${config.icon}`;
    icon.setAttribute('aria-hidden', 'true');
    iconWrapper.appendChild(icon);

    const content = document.createElement('div');
    content.className = 'min-w-0 flex-1 pt-0.5';
    const title = document.createElement('p');
    title.className = 'text-sm font-bold text-slate-900';
    title.textContent = config.title;
    const messageElement = document.createElement('p');
    messageElement.className = 'mt-1 break-words text-sm leading-5 text-slate-600';
    messageElement.textContent = String(message);
    content.append(title, messageElement);

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'ml-1 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500';
    closeButton.setAttribute('aria-label', 'Đóng thông báo');
    closeButton.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';

    let timeoutId;
    let removed = false;
    const dismiss = () => {
        if (removed) return;
        removed = true;
        clearTimeout(timeoutId);
        toast.classList.add('opacity-0', 'translate-y-2');
        setTimeout(() => {
            toast.remove();
            if (!container.childElementCount) container.remove();
        }, 220);
    };

    closeButton.addEventListener('click', dismiss);
    toast.append(iconWrapper, content, closeButton);
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.remove('opacity-0', 'translate-y-2'));
    timeoutId = setTimeout(dismiss, duration);
}

function queueNotification(message, type = 'info') {
    sessionStorage.setItem('travelai-pending-notification', JSON.stringify({ message, type }));
}

function showPendingNotification() {
    const pending = sessionStorage.getItem('travelai-pending-notification');
    if (!pending) return;

    sessionStorage.removeItem('travelai-pending-notification');
    try {
        const notification = JSON.parse(pending);
        showNotification(notification.message, notification.type);
    } catch (error) {
        console.error('Không thể hiển thị thông báo đã lưu:', error);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showPendingNotification, { once: true });
} else {
    showPendingNotification();
}
